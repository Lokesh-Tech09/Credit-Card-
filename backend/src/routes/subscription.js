const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { query } = require('../db');
const authMiddleware = require('../middleware/auth');
const userStore = require('../db/user-store');

// These values have been published in this repo, so they must never be accepted as real secrets.
const PUBLIC_VALUES = ['rzp_test_placeholder_key_id', 'rzp_test_placeholder_key_secret', 'stackr_webhook_secret'];
const readSecret = (name) => {
  const value = (process.env[name] || '').trim();
  return value && !PUBLIC_VALUES.includes(value) ? value : null;
};

const RAZORPAY_KEY_ID = readSecret('RAZORPAY_KEY_ID');
const RAZORPAY_KEY_SECRET = readSecret('RAZORPAY_KEY_SECRET');
const RAZORPAY_WEBHOOK_SECRET = readSecret('RAZORPAY_WEBHOOK_SECRET');

const paymentsConfigured = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
const razorpayInstance = paymentsConfigured
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;

if (!paymentsConfigured) {
  console.warn('[Payments] Disabled: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env');
}

const requirePayments = (req, res, next) => {
  if (!paymentsConfigured) return res.status(503).json({ error: 'Payments are not set up on this server' });
  next();
};

const PRO_PRICE_PAISE = 999 * 100; // ₹999 / year

const signatureMatches = (data, secret, signature) => {
  if (typeof signature !== 'string') return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(data).digest('hex'));
  const received = Buffer.from(signature);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

const isDbAvailable = async () => {
  try {
    await query('SELECT 1');
    return true;
  } catch { return false; }
};

// ── GET Current Subscription ──────────────────────────────────────────────────
router.get('/status', authMiddleware, async (req, res) => {
  try {
    if (await isDbAvailable()) {
      const result = await query(
        'SELECT plan_type, status, end_date FROM user_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
        [req.user.userId]
      );
      if (result.rows.length > 0) {
        return res.json({ subscription: result.rows[0] });
      } else {
        return res.json({ subscription: { plan_type: 'free', status: 'active', end_date: null } });
      }
    } else {
      const sub = userStore.getSubscription(req.user.userId);
      return res.json({ subscription: sub || { plan_type: 'free', status: 'active', end_date: null } });
    }
  } catch (error) {
    console.error('Fetch Subscription Error:', error);
    res.status(500).json({ error: 'Failed to fetch subscription status' });
  }
});

// ── Create Order ──────────────────────────────────────────────────────────────
router.post('/create-order', authMiddleware, requirePayments, async (req, res) => {
  try {
    const amount = PRO_PRICE_PAISE;
    const currency = 'INR';

    const options = {
      amount,
      currency,
      receipt: `receipt_order_${req.user.userId}`,
      payment_capture: 1, // Auto capture
      notes: { user_id: String(req.user.userId) } // checked again in verify-payment
    };

    const order = await razorpayInstance.orders.create(options);
    if (!order) return res.status(500).json({ error: 'Failed to create Razorpay order' });

    // key_id is the public half of the key pair; the checkout window needs it
    res.json({ id: order.id, amount: order.amount, currency: order.currency, key_id: RAZORPAY_KEY_ID });
  } catch (error) {
    console.error('Create Order Error:', error);
    res.status(500).json({ error: 'Failed to initiate payment' });
  }
});

// ── Verify Payment ────────────────────────────────────────────────────────────
router.post('/verify-payment', authMiddleware, requirePayments, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Invalid payment details' });
  }

  // Verify Signature
  if (!signatureMatches(`${razorpay_order_id}|${razorpay_payment_id}`, RAZORPAY_KEY_SECRET, razorpay_signature)) {
    return res.status(400).json({ error: 'Transaction not legit!' });
  }

  // A valid signature only proves that someone paid. Check it was this user, for this plan.
  let order;
  try {
    order = await razorpayInstance.orders.fetch(razorpay_order_id);
  } catch (error) {
    console.error('Fetch Order Error:', error);
    return res.status(502).json({ error: 'Could not confirm the payment with Razorpay' });
  }
  if (order.notes?.user_id !== String(req.user.userId) || Number(order.amount) !== PRO_PRICE_PAISE) {
    return res.status(400).json({ error: 'This payment does not match your account' });
  }

  // One year from the order date, so sending the same payment again cannot add more time
  const endDate = new Date(order.created_at * 1000);
  endDate.setFullYear(endDate.getFullYear() + 1);

  try {
    if (await isDbAvailable()) {
      // Create or update subscription
      // Set previous active to inactive
      await query(
        'UPDATE user_subscriptions SET status = $1 WHERE user_id = $2 AND status = $3',
        ['inactive', req.user.userId, 'active']
      );

      await query(
        `INSERT INTO user_subscriptions 
        (user_id, plan_type, status, start_date, end_date, razorpay_payment_id, razorpay_order_id, razorpay_signature) 
        VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4, $5, $6, $7)`,
        [req.user.userId, 'pro', 'active', endDate, razorpay_payment_id, razorpay_order_id, razorpay_signature]
      );
    } else {
      userStore.updateSubscription(req.user.userId, 'pro', 'active', endDate);
    }

    res.json({ success: true, message: 'Payment successful, Pro activated!' });
  } catch (error) {
    console.error('Payment DB Error:', error);
    res.status(500).json({ error: 'Failed to process successful payment internally' });
  }
});

// ── Webhook Handler ───────────────────────────────────────────────────────────
router.post('/webhook', async (req, res) => {
  const secret = RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: 'Webhook is not set up on this server' });

  // rawBody is saved by express.json() in server.js
  if (req.rawBody && signatureMatches(req.rawBody, secret, req.headers['x-razorpay-signature'])) {
    console.log('Webhook validated successfully.');
    
    // Process Event
    const event = req.body;
    
    if (event.event === 'payment.captured') {
        const paymentData = event.payload.payment.entity;
        console.log(`Payment captured: ${paymentData.id} for amount ${paymentData.amount}`);
        // Can optionally log to db here if we identify the user (could pass user_id in notes)
    } else if (event.event === 'payment.failed') {
        const paymentData = event.payload.payment.entity;
        console.log(`Payment failed: ${paymentData.id}`);
    }

    res.status(200).json({ status: 'ok' });
  } else {
    console.warn('Webhook signature mismatch!');
    res.status(403).json({ error: 'Invalid webhook signature' });
  }
});

module.exports = router;
