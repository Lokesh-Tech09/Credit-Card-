CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  monthly_income INTEGER DEFAULT 0,
  credit_score INTEGER DEFAULT 750,
  spending_profile JSONB DEFAULT '{"shopping": 0, "travel": 0, "fuel": 0, "bills": 0}',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cards (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  bank VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL, -- (cashback, travel, fuel, rewards)
  joining_fee INTEGER DEFAULT 0,
  annual_fee INTEGER DEFAULT 0,
  reward_rate VARCHAR(100),
  cashback_rules JSONB,
  lounge_access VARCHAR(100),
  fuel_benefits VARCHAR(100),
  insurance_details VARCHAR(255),
  eligibility_score_min INTEGER DEFAULT 650,
  affiliate_link VARCHAR(500),
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_cards (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  card_name VARCHAR(150) NOT NULL,
  bank VARCHAR(100) NOT NULL,
  card_type VARCHAR(50) NOT NULL,
  credit_limit INTEGER DEFAULT 0,
  annual_fee INTEGER DEFAULT 0,
  interest_rate DECIMAL(5,2) DEFAULT 0.0,
  billing_cycle_days INTEGER DEFAULT 30,
  due_date INTEGER DEFAULT 1, -- Day of the month
  reward_rates JSONB DEFAULT '{"general": 0, "online": 0, "fuel": 0, "travel": 0, "dining": 0}',
  joining_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS offers (
  id SERIAL PRIMARY KEY,
  card_id INTEGER REFERENCES cards(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  expiry_date TIMESTAMP,
  bonus_value INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_activity (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(50) NOT NULL, -- (viewed, compared, applied)
  card_id INTEGER REFERENCES cards(id) ON DELETE CASCADE,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  card_id INTEGER REFERENCES cards(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'clicked', -- (clicked, redirected, approved)
  affiliate_source VARCHAR(100),
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  plan_type VARCHAR(50) DEFAULT 'free', -- (free, pro)
  status VARCHAR(50) DEFAULT 'active', -- (active, inactive, expired)
  start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  end_date TIMESTAMP,
  razorpay_payment_id VARCHAR(255),
  razorpay_order_id VARCHAR(255),
  razorpay_signature VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Older versions re-inserted the seed cards on every start. Point any references at the
-- first copy of each card, remove the extra copies, then stop it happening again.
CREATE TEMP TABLE card_copies ON COMMIT DROP AS
  SELECT id, MIN(id) OVER (PARTITION BY name, bank) AS keep_id FROM cards;
UPDATE offers o SET card_id = c.keep_id FROM card_copies c WHERE o.card_id = c.id AND c.id <> c.keep_id;
UPDATE user_activity a SET card_id = c.keep_id FROM card_copies c WHERE a.card_id = c.id AND c.id <> c.keep_id;
UPDATE applications a SET card_id = c.keep_id FROM card_copies c WHERE a.card_id = c.id AND c.id <> c.keep_id;
DELETE FROM cards USING card_copies c WHERE cards.id = c.id AND c.id <> c.keep_id;
CREATE UNIQUE INDEX IF NOT EXISTS cards_name_bank_key ON cards (name, bank);

-- Seed Data (ids match the card list used by the frontend)
INSERT INTO cards (id, name, bank, type, joining_fee, annual_fee, reward_rate, cashback_rules, lounge_access, fuel_benefits, insurance_details, eligibility_score_min, affiliate_link) VALUES 
(1, 'HDFC Millennia', 'HDFC Bank', 'Cashback', 1000, 1000, '10x CashPoints', '{"amazon": 5, "flipkart": 5, "other": 1}', '4 / yr', '1% waiver', 'Purchase Protect', 700, 'https://hdfc.com/apply/millennia'),
(2, 'SimplyCLICK SBI', 'SBI Card', 'Rewards', 499, 499, '10x Reward Pts', '{"amazon": 1.25, "other": 0.25}', '2 / yr', 'None', 'None', 680, 'https://sbicard.com/apply/simplyclick'),
(3, 'Axis Neo Travel', 'Axis Bank', 'Travel', 0, 0, '2x Miles', '{"travel": 1, "other": 0.5}', '2 / yr', '1% waiver', 'Travel Cover', 650, 'https://axisbank.com/apply/neo'),
(4, 'IDFC First WOW', 'IDFC First', 'Rewards', 0, 0, '3x on Fuel', '{"fuel": 1.5, "other": 0.5}', '4 / yr', '1% waiver', 'Road Side', 650, 'https://idfcfirstbank.com/apply/wow'),
(5, 'SBI IRCTC', 'SBI Card', 'Travel', 500, 500, '5x on Trains', '{"trains": 5, "other": 0.5}', '2 / yr', 'None', 'Travel Insur.', 680, 'https://sbicard.com/apply/irctc'),
(6, 'SBI Cashback', 'SBI Card', 'Cashback', 999, 999, '1x Base', '{"online": 5, "other": 1}', '2 / yr', 'None', 'None', 700, 'https://sbicard.com/apply/cashback'),
(7, 'HDFC Freedom', 'HDFC Bank', 'Rewards', 500, 500, '10x on Select', '{"grocery": 3.3, "other": 0.5}', '2 / yr', '1% waiver', 'Purchase Prot.', 680, 'https://www.hdfcbank.com/personal/pay/cards/credit-cards/freedom-credit-card'),
(8, 'BPCL IndusInd', 'IndusInd', 'Fuel', 0, 0, '5x on Fuel', '{"fuel": 2.65, "other": 0.5}', '4 / yr', '4x at BPCL', 'Road Side', 650, 'https://www.indusind.com/in/en/personal/cards/credit-cards/bpcl-platinum-credit-card.html'),
(9, 'Axis LIC Card', 'Axis Bank', 'Rewards', 0, 0, '2x on LIC', '{"bills": 1, "other": 0.5}', '2 / yr', '1% waiver', 'LIC Cover', 650, 'https://www.axisbank.com/retail/cards/credit-card/lic-axis-bank-signature-credit-card'),
(10, 'HSBC Travel One', 'HSBC', 'Travel', 4999, 4999, '3x Intl Miles', '{"travel": 2, "other": 0.5}', '8 / yr', '1% waiver', 'Global Cover', 720, 'https://www.hsbc.co.in/credit-cards/products/travel-one/')
ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('cards', 'id'), (SELECT MAX(id) FROM cards));
