-- ============================================
-- Book My Artist - Complete Database Schema
-- ============================================

-- Users table (all user types)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'organizer', -- 'super_admin', 'artist', 'organizer'
  name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Artist profiles
CREATE TABLE IF NOT EXISTS artist_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  stage_name TEXT,
  bio TEXT,
  category TEXT NOT NULL, -- 'actor', 'singer', 'dancer', 'comedian', 'anchor', 'band', 'other'
  sub_categories TEXT, -- JSON array of sub-categories
  industry TEXT, -- 'bollywood', 'marathi', 'punjabi', 'south', 'multi'
  languages TEXT, -- JSON array
  experience_years INTEGER DEFAULT 0,
  city TEXT,
  state TEXT,
  profile_banner_url TEXT,
  portfolio_images TEXT, -- JSON array of image URLs
  portfolio_videos TEXT, -- JSON array of video URLs
  social_instagram TEXT,
  social_youtube TEXT,
  social_facebook TEXT,
  social_twitter TEXT,
  imdb_url TEXT,
  approval_status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  approval_note TEXT,
  approved_by INTEGER,
  approved_at DATETIME,
  is_featured INTEGER DEFAULT 0,
  total_bookings INTEGER DEFAULT 0,
  rating REAL DEFAULT 0,
  rating_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (approved_by) REFERENCES users(id)
);

-- Artist rate/pricing
CREATE TABLE IF NOT EXISTS artist_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL,
  event_type TEXT NOT NULL, -- 'corporate', 'wedding', 'concert', 'natak', 'film_shoot', 'tv_shoot', 'daily_soap', 'other'
  min_rate INTEGER NOT NULL, -- in INR
  max_rate INTEGER NOT NULL, -- in INR
  currency TEXT DEFAULT 'INR',
  duration_hours INTEGER DEFAULT 2, -- base hours included
  travel_included INTEGER DEFAULT 0, -- 0=not included, 1=included
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Artist works / credits
CREATE TABLE IF NOT EXISTS artist_works (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL, -- 'movie', 'web_series', 'natak', 'album', 'tv_show', 'advertisement', 'other'
  role TEXT,
  year INTEGER,
  status TEXT DEFAULT 'released', -- 'released', 'upcoming', 'ongoing'
  platform TEXT, -- 'netflix', 'amazon', 'hotstar', 'zee5', 'theater', 'other'
  poster_url TEXT,
  trailer_url TEXT,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Artist availability calendar
CREATE TABLE IF NOT EXISTS artist_availability (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  status TEXT DEFAULT 'available', -- 'available', 'booked', 'blocked'
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(artist_id, date),
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Events (by organizers)
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organizer_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL, -- 'corporate', 'wedding', 'concert', 'natak', 'film_shoot', 'tv_shoot', 'daily_soap', 'other'
  event_date TEXT NOT NULL, -- YYYY-MM-DD
  event_time TEXT, -- HH:MM
  duration_hours INTEGER DEFAULT 2,
  venue TEXT,
  city TEXT,
  state TEXT,
  budget_min INTEGER NOT NULL,
  budget_max INTEGER NOT NULL,
  audience_size INTEGER,
  requirements TEXT, -- additional requirements
  status TEXT DEFAULT 'open', -- 'open', 'artists_requested', 'confirmed', 'completed', 'cancelled'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organizer_id) REFERENCES users(id)
);

-- Booking requests (organizer → artist)
CREATE TABLE IF NOT EXISTS booking_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  organizer_id INTEGER NOT NULL,
  artist_id INTEGER NOT NULL,
  offered_amount INTEGER NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'pending', -- 'pending', 'accepted', 'rejected', 'confirmed', 'cancelled'
  artist_response_note TEXT,
  responded_at DATETIME,
  confirmed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id),
  FOREIGN KEY (organizer_id) REFERENCES users(id),
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Payments
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  organizer_id INTEGER NOT NULL,
  artist_id INTEGER NOT NULL,
  total_amount INTEGER NOT NULL,
  platform_fee INTEGER NOT NULL, -- 10% of total
  artist_amount INTEGER NOT NULL, -- 90% of total
  currency TEXT DEFAULT 'INR',
  payment_status TEXT DEFAULT 'pending', -- 'pending', 'paid_to_platform', 'released_to_artist', 'refunded'
  payment_method TEXT, -- 'upi', 'netbanking', 'card', 'wallet'
  transaction_id TEXT,
  paid_at DATETIME,
  released_at DATETIME,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES booking_requests(id),
  FOREIGN KEY (event_id) REFERENCES events(id),
  FOREIGN KEY (organizer_id) REFERENCES users(id),
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'info', -- 'info', 'success', 'warning', 'error'
  link TEXT,
  is_read INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Reviews / Ratings
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  reviewer_id INTEGER NOT NULL,
  artist_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
  review_text TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES booking_requests(id),
  FOREIGN KEY (reviewer_id) REFERENCES users(id),
  FOREIGN KEY (artist_id) REFERENCES artist_profiles(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_artist_profiles_status ON artist_profiles(approval_status);
CREATE INDEX IF NOT EXISTS idx_artist_profiles_category ON artist_profiles(category);
CREATE INDEX IF NOT EXISTS idx_artist_availability_date ON artist_availability(artist_id, date);
CREATE INDEX IF NOT EXISTS idx_events_organizer ON events(organizer_id);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_booking_requests_event ON booking_requests(event_id);
CREATE INDEX IF NOT EXISTS idx_booking_requests_artist ON booking_requests(artist_id);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
