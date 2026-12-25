// Small input checks shared by the routes. Each returns an error message, or null when valid.
const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isNumber = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isInteger = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumberMap = (v, max) =>
  isObject(v) && Object.keys(v).length <= 20 && Object.values(v).every(n => isNumber(n, 0, max));

const MAX_RUPEES = 1000000000;

const checkRegister = ({ name, email, password }) => {
  if (!isText(name, 100)) return 'Name is required (up to 100 characters)';
  if (!isText(email, 255) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address';
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters';
  if (Buffer.byteLength(password) > 72) return 'Password is too long'; // bcrypt ignores anything past 72 bytes
  return null;
};

const checkLogin = ({ email, password }) =>
  isText(email, 255) && isText(password, 1000) ? null : 'Email and password are required';

const checkProfile = ({ monthly_income, credit_score, spending_profile }) => {
  if (!isInteger(monthly_income, 0, MAX_RUPEES)) return 'Monthly income must be a whole number, 0 or more';
  if (!isInteger(credit_score, 300, 900)) return 'Credit score must be between 300 and 900';
  if (!isNumberMap(spending_profile, MAX_RUPEES)) return 'Spending profile is not valid';
  return null;
};

const checkUserCard = (c) => {
  if (!isText(c.card_name, 150)) return 'Card name is required (up to 150 characters)';
  if (!isText(c.bank, 100)) return 'Bank is required (up to 100 characters)';
  if (!isText(c.card_type, 50)) return 'Card type is required';
  if (!isInteger(c.credit_limit, 0, MAX_RUPEES)) return 'Credit limit must be a whole number, 0 or more';
  if (!isInteger(c.annual_fee, 0, MAX_RUPEES)) return 'Annual fee must be a whole number, 0 or more';
  if (!isNumber(c.interest_rate, 0, 100)) return 'Interest rate must be between 0 and 100';
  if (!isInteger(c.billing_cycle_days, 1, 366)) return 'Billing cycle must be between 1 and 366 days';
  if (!isInteger(c.due_date, 1, 31)) return 'Due date must be between 1 and 31';
  if (!isNumberMap(c.reward_rates, 100)) return 'Reward rates must be between 0 and 100';
  if (typeof c.joining_date !== 'string' || Number.isNaN(Date.parse(c.joining_date))) return 'Joining date is not valid';
  return null;
};

const checkCompare = ({ category, estimated_spend }) => {
  if (!isText(category, 50)) return 'Category is required';
  if (!isNumber(estimated_spend, 0, MAX_RUPEES)) return 'Estimated spend must be 0 or more';
  return null;
};

const checkRank = ({ priorities = {}, profile = {} }) => {
  if (!isNumberMap(priorities, 10)) return 'Priorities must be between 0 and 10';
  if (!isNumberMap(profile, MAX_RUPEES)) return 'Spending must be 0 or more';
  return null;
};

// Turns a check into Express middleware
const validate = (check) => (req, res, next) => {
  const error = check(isObject(req.body) ? req.body : {});
  if (error) return res.status(400).json({ error });
  req.body = req.body || {};
  next();
};

module.exports = { validate, checkRegister, checkLogin, checkProfile, checkUserCard, checkCompare, checkRank };
