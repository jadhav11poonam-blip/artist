-- Migration 0003: Add profile_photo_url to artist_profiles
ALTER TABLE artist_profiles ADD COLUMN profile_photo_url TEXT;
