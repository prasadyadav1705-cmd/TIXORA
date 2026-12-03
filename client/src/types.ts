export type UserRole = 'ADMIN' | 'ORGANISER' | 'USER';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  created_at: number;
}

export interface EventItem {
  id: string;
  organizer_id: string;
  organizer_name?: string;
  name: string;
  description: string;
  category: string;
  city?: string;
  venue: string;
  event_date: string;
  start_time: string;
  end_time: string;
  image_url: string;
  price: number;
  contact_info: string;
  capacity: number;
  active_holds: number;
  confirmed_bookings: number;
  available: number;
  held_seats?: number[];
  confirmed_seats?: number[];
  created_at: number;
}

export interface HoldItem {
  id: string;
  event_id: string;
  event_name?: string;
  event_venue?: string;
  event_date?: string;
  event_price?: number;
  user_id: string;
  user_name?: string;
  user_email?: string;
  seats: number;
  seat_numbers: number[];
  status: 'ACTIVE' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  expires_at: number;
  created_at: number;
  updated_at: number;
}

export interface BookingItem {
  id: string;
  hold_id: string;
  event_id: string;
  event_name?: string;
  event_venue?: string;
  event_date?: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  seats: number;
  seat_numbers: number[];
  amount: number;
  payment_method: string;
  payment_ref: string;
  payment_status: string;
  status: 'CONFIRMED' | 'CANCELLED';
  idempotency_key: string;
  created_at: number;
  cancelled_at: number | null;
}
