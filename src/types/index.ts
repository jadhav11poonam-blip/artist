// Book My Artist - TypeScript Types

export type UserRole = 'super_admin' | 'artist' | 'organizer';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ArtistCategory = 'actor' | 'singer' | 'dancer' | 'comedian' | 'anchor' | 'band' | 'other';
export type EventType = 'corporate' | 'wedding' | 'concert' | 'natak' | 'film_shoot' | 'tv_shoot' | 'daily_soap' | 'other';
export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'confirmed' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid_to_platform' | 'released_to_artist' | 'refunded';
export type AvailabilityStatus = 'available' | 'booked' | 'blocked';
export type WorkStatus = 'released' | 'upcoming' | 'ongoing';
export type WorkType = 'movie' | 'web_series' | 'natak' | 'album' | 'tv_show' | 'advertisement' | 'other';

export interface User {
  id: number;
  email: string;
  password_hash: string;
  role: UserRole;
  name: string;
  phone?: string;
  avatar_url?: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface ArtistProfile {
  id: number;
  user_id: number;
  stage_name?: string;
  bio?: string;
  category: ArtistCategory;
  sub_categories?: string;
  industry?: string;
  languages?: string;
  experience_years: number;
  city?: string;
  state?: string;
  profile_banner_url?: string;
  portfolio_images?: string;
  portfolio_videos?: string;
  social_instagram?: string;
  social_youtube?: string;
  social_facebook?: string;
  social_twitter?: string;
  imdb_url?: string;
  approval_status: ApprovalStatus;
  approval_note?: string;
  approved_by?: number;
  approved_at?: string;
  is_featured: number;
  total_bookings: number;
  rating: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
}

export interface ArtistRate {
  id: number;
  artist_id: number;
  event_type: EventType;
  min_rate: number;
  max_rate: number;
  currency: string;
  duration_hours: number;
  travel_included: number;
  notes?: string;
}

export interface ArtistWork {
  id: number;
  artist_id: number;
  title: string;
  type: WorkType;
  role?: string;
  year?: number;
  status: WorkStatus;
  platform?: string;
  poster_url?: string;
  trailer_url?: string;
  description?: string;
  created_at: string;
}

export interface ArtistAvailability {
  id: number;
  artist_id: number;
  date: string;
  status: AvailabilityStatus;
  note?: string;
}

export interface Event {
  id: number;
  organizer_id: number;
  title: string;
  description?: string;
  event_type: EventType;
  event_date: string;
  event_time?: string;
  duration_hours: number;
  venue?: string;
  city?: string;
  state?: string;
  budget_min: number;
  budget_max: number;
  audience_size?: number;
  requirements?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface BookingRequest {
  id: number;
  event_id: number;
  organizer_id: number;
  artist_id: number;
  offered_amount: number;
  message?: string;
  status: BookingStatus;
  artist_response_note?: string;
  responded_at?: string;
  confirmed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: number;
  booking_id: number;
  event_id: number;
  organizer_id: number;
  artist_id: number;
  total_amount: number;
  platform_fee: number;
  artist_amount: number;
  currency: string;
  payment_status: PaymentStatus;
  payment_method?: string;
  transaction_id?: string;
  paid_at?: string;
  released_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface Bindings {
  DB: D1Database;
  JWT_SECRET: string;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
}

export interface JWTPayload {
  userId: number;
  email: string;
  role: UserRole;
  name: string;
}
