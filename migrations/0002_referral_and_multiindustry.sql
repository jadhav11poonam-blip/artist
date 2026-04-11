-- ============================================
-- Migration 002: Referral System + Multi Industry
-- ============================================

-- Add referral_code to users table (without UNIQUE constraint via ALTER)
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN referred_by INTEGER;

-- Add industries JSON field to artist_profiles (replaces single industry)
ALTER TABLE artist_profiles ADD COLUMN industries TEXT; -- JSON array e.g. ["bollywood","marathi","south"]

-- Referral commissions table
CREATE TABLE IF NOT EXISTS referral_commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id INTEGER NOT NULL,         -- artist who referred
  referred_user_id INTEGER NOT NULL,    -- artist who was referred
  payment_id INTEGER NOT NULL,          -- payment on which commission is earned
  event_id INTEGER NOT NULL,
  total_event_amount INTEGER NOT NULL,  -- total payment amount
  commission_rate REAL DEFAULT 2.0,     -- 2%
  commission_amount INTEGER NOT NULL,   -- 2% of total_event_amount
  status TEXT DEFAULT 'pending',        -- 'pending', 'paid'
  paid_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (referrer_id) REFERENCES users(id),
  FOREIGN KEY (referred_user_id) REFERENCES users(id),
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (event_id) REFERENCES events(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by);
CREATE INDEX IF NOT EXISTS idx_referral_commissions_referrer ON referral_commissions(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referral_commissions_payment ON referral_commissions(payment_id);
CREATE INDEX IF NOT EXISTS idx_referral_commissions_status ON referral_commissions(status);
