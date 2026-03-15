-- Seed data for Book My Artist
-- Super Admin
INSERT OR IGNORE INTO users (email, password_hash, role, name, phone) VALUES 
  ('admin@bookmyartist.in', '$2a$10$superadminhash', 'super_admin', 'Super Admin', '9999999999');

-- Sample Artists
INSERT OR IGNORE INTO users (email, password_hash, role, name, phone) VALUES 
  ('arun.kadam@example.com', '$2a$10$artisthash1', 'artist', 'Arun Kadam', '9876543210'),
  ('priya.sharma@example.com', '$2a$10$artisthash2', 'artist', 'Priya Sharma', '9876543211'),
  ('rahul.dev@example.com', '$2a$10$artisthash3', 'artist', 'Rahul Dev', '9876543212');

-- Sample Organizer
INSERT OR IGNORE INTO users (email, password_hash, role, name, phone) VALUES 
  ('event.organizer@example.com', '$2a$10$organizerhash1', 'organizer', 'Amit Patel', '9876543220');

-- Sample Artist Profiles (approved)
INSERT OR IGNORE INTO artist_profiles (user_id, stage_name, bio, category, industry, languages, experience_years, city, state, approval_status) VALUES
  (2, 'Arun Kadam', 'Award-winning Marathi film and theater actor with 15+ years of experience in Marathi cinema and stage performances.', 'actor', 'marathi', '["Marathi","Hindi"]', 15, 'Pune', 'Maharashtra', 'approved'),
  (3, 'Priya Sharma', 'Versatile singer known for Bollywood and Marathi folk music. Performed at 500+ events across India.', 'singer', 'bollywood', '["Hindi","Marathi","Punjabi"]', 10, 'Mumbai', 'Maharashtra', 'approved'),
  (4, 'Rahul Dev', 'Stand-up comedian and anchor for corporate events and TV shows. Best known for Maharashtra comedy circuit.', 'comedian', 'marathi', '["Marathi","Hindi","English"]', 8, 'Nashik', 'Maharashtra', 'pending');

-- Sample rates
INSERT OR IGNORE INTO artist_rates (artist_id, event_type, min_rate, max_rate) VALUES
  (1, 'natak', 75000, 100000),
  (1, 'film_shoot', 150000, 300000),
  (1, 'corporate', 50000, 75000),
  (2, 'concert', 100000, 200000),
  (2, 'wedding', 75000, 150000),
  (2, 'corporate', 50000, 100000);

-- Sample works
INSERT OR IGNORE INTO artist_works (artist_id, title, type, role, year, status, platform) VALUES
  (1, 'Natsamrat', 'natak', 'Lead Actor', 2019, 'released', 'theater'),
  (1, 'Fatteshikast', 'movie', 'Supporting Role', 2019, 'released', 'theater'),
  (1, 'Upcoming Marathi Film 2025', 'movie', 'Lead Actor', 2025, 'upcoming', 'theater'),
  (2, 'Sai Pallavi Concert Tour', 'album', 'Playback Singer', 2023, 'released', 'other'),
  (2, 'Bigg Boss Marathi', 'tv_show', 'Guest Performer', 2023, 'released', 'other');

-- Sample availability
INSERT OR IGNORE INTO artist_availability (artist_id, date, status) VALUES
  (1, '2025-04-15', 'available'),
  (1, '2025-04-16', 'available'),
  (1, '2025-04-20', 'booked'),
  (1, '2025-05-01', 'available'),
  (1, '2025-05-10', 'available'),
  (2, '2025-04-15', 'available'),
  (2, '2025-04-18', 'booked'),
  (2, '2025-05-05', 'available');
