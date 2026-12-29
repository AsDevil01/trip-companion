export type TravelMode = 'bus' | 'train' | 'flight' | 'drive' | 'cab';
export type BookingKind = 'bus' | 'train' | 'flight' | 'cab' | 'drive' | 'stay' | 'activity' | 'insurance' | 'other';
export type ItemKind = 'travel' | 'stay' | 'food' | 'sight' | 'activity' | 'free';

export type PlanItem = {
  time: string;
  title: string;
  kind: ItemKind;
  place?: string;
  duration?: string;
  cost_per_person?: number;
  note?: string;
};

export type PlanDay = { date: string; label: string; items: PlanItem[] };

export type TravelOption = {
  mode: TravelMode;
  title: string;
  depart: string;
  arrive: string;
  duration: string;
  price_per_person: number;
  /** What this kind of ride usually costs each, when the plan says it as a range. */
  price_low?: number;
  price_high?: number;
  note?: string;
  best?: boolean;
  /** YYYY-MM-DD the journey leaves; an overnight bus can leave the evening before the trip starts. */
  depart_date?: string;
  /** Set when the train is a real one from RailCore's timetable; fare_real says whether its fare is real too, ahead that the trip is past the booking window and the train came from the current timetable. */
  rail?: { source: string; train_number: string; from: string; to: string; class: string | null; fare_real: boolean; checked_at: string; ahead?: boolean };
};

export type StayOption = {
  name: string;
  kind: string;
  area: string;
  /** Per room. */
  price_per_night: number;
  rooms: number;
  note?: string;
  best?: boolean;
  /** Set for a real hotel from the search: its id there, a photo, its rating, and when its guide price was looked up. */
  id?: string;
  photo?: string | null;
  rating?: number | null;
  seen_at?: string;
};

export type ChecklistItem = { kind: BookingKind; title: string; when?: string; note?: string };

export type TripPlan = {
  title: string;
  destination: string;
  theme: string;
  summary: string;
  start_date: string;
  end_date: string;
  nights: number;
  per_person: { total: number; travel: number; stay: number; food: number; local: number };
  getting_there: TravelOption[];
  getting_back: TravelOption[];
  stays: StayOption[];
  days: PlanDay[];
  checklist: ChecklistItem[];
  tips: string[];
  watch: string[];
};

export type PlanRequest = {
  text?: string;
  destination?: string;
  start_city: string;
  length: 'weekend' | 'short' | 'week';
  start_date?: string;
  end_date?: string;
  travellers: number;
  who: 'solo' | 'couple' | 'friends' | 'family';
  budget_per_person?: number;
  food?: 'veg' | 'any';
  pace?: 'relaxed' | 'packed';
  modes?: TravelMode[];
  wishes?: string;
};

/** What the app understood from a typed trip request. Empty fields mean "not said". */
export type ParsedTrip = {
  destination: string;
  start_city: string;
  start_date: string | null;
  end_date: string | null;
  date_label: string;
  travellers: number | null;
  who: PlanRequest['who'] | null;
  budget_per_person: number | null;
  food: 'veg' | 'any' | null;
  pace: 'relaxed' | 'packed' | null;
  modes: TravelMode[];
  wishes: string;
  /** A link or screenshot they shared: whether it could be read, and the page's title. */
  source?: { kind: 'link' | 'image'; title: string; ok: boolean } | null;
};

// ---------- hotels (liteAPI) ----------
export type HotelResult = {
  id: string;
  name: string;
  stars: number | null;
  rating: number | null;
  reviews: number | null;
  address: string;
  area: string;
  tags: string[];
  photo: string | null;
  photos: string[];
  offerId: string;
  total: number;
  perNight: number;
  currency: string;
  refundable: boolean;
  roomName: string;
  board: string;
  /** How far it is from the middle of the town that was searched. */
  km?: number | null;
};

/** `occupancies` says how the group was split into rooms, `wide` that places around the town were added. */
export type HotelSearch = { place: { placeId: string; name: string } | null; nights: number; occupancies: { adults: number }[]; hotels: HotelResult[]; wide?: boolean; mode: 'sandbox' | 'live' };

export type RoomOffer = { offerId: string; name: string; board: string; total: number; perNight: number; currency: string; refundable: boolean; cancelBy: string | null; photos: string[] };

export type HotelDetails = {
  hotel: {
    id: string;
    name: string;
    description: string;
    important: string;
    photos: string[];
    stars: number | null;
    rating: number | null;
    reviews: number | null;
    address: string;
    city: string;
    facilities: string[];
    checkinTime: string;
    checkoutTime: string;
  };
  rooms: RoomOffer[];
  ratesError: string | null;
  mode: 'sandbox' | 'live';
};

export type Prebook = { prebookId: string; transactionId: string; secretKey: string; price: number; currency: string; hotelId: string; mode: 'sandbox' | 'live' };

export type HotelBooking = { bookingId: string; status: string; confirmation: string; checkin: string; checkout: string; hotelName: string; price: number; currency: string; mode: 'sandbox' | 'live' };

export type Role = 'owner' | 'planner' | 'member' | 'viewer';

export type Trip = {
  id: string;
  owner_id: string;
  title: string;
  destination: string | null;
  start_city: string | null;
  start_date: string | null;
  end_date: string | null;
  travellers: number;
  budget_per_person: number | null;
  theme: string;
  status: 'planning' | 'upcoming' | 'ongoing' | 'done';
  request: PlanRequest | Record<string, never>;
  plan: TripPlan | null;
  invite_token: string;
  created_at: string;
  updated_at: string;
};

export type Member = { trip_id: string; user_id: string; role: Role; joined_at: string; name: string };

export type Proposal = {
  summary: string;
  day_index: number;
  before: string[];
  after: string[];
  items: PlanItem[];
  old_items?: PlanItem[];
  status: 'pending' | 'applied' | 'dismissed' | 'undone';
  requested_by?: string;
  applied_by?: string;
};

/** A change Trip AI made (kind 'action', with Undo) or suggested (kind 'proposal' with v: 2, applied by a planner). */
export type Change = {
  v: 2;
  summary: string;
  changes: string[];
  status: 'pending' | 'applied' | 'dismissed' | 'undone';
  op_id?: string;
  requested_by?: string;
  applied_by?: string;
  undone_by?: string;
  big?: boolean;
  /** A person changed this by hand (e.g. moved the dates), not Trip AI. */
  manual?: boolean;
};

export type Message = {
  id: string;
  trip_id: string;
  user_id: string | null;
  kind: 'user' | 'ai' | 'system' | 'proposal' | 'action' | 'poll';
  body: string | null;
  payload: (Partial<Proposal> & Partial<Omit<Change, 'status'>> & { basis?: string; asked?: string; private?: boolean; model?: string; choices?: string[] }) | null;
  visible_to: string | null;
  created_at: string;
  /** Only on this device: written here and still on its way to the server. */
  pending?: boolean;
};

export type Booking = {
  id: string;
  trip_id: string;
  kind: BookingKind;
  title: string;
  status: 'to_book' | 'booked' | 'not_needed';
  status_source: string | null;
  assignee: string | null;
  details: Record<string, unknown> & {
    when?: string;
    note?: string;
    option?: TravelOption | StayOption;
    /** Hotels someone put aside for the group to look at and vote on. */
    shortlist?: StayOption[];
    ticket?: TicketFields;
    /** Someone asked the organiser to book it for them on WhatsApp. */
    requested?: { by: string; at: string; to: string };
    /** Who marked it booked. */
    booked_by?: string;
    /** Booked for the plan before this one ("for Madikeri", "from Bengaluru"): kept so it can be cancelled. */
    old?: { label: string; of: string; cancelled?: boolean };
    /** A stay booked in the app (test bookings in sandbox mode). */
    hotel?: { id: string; name: string; photo?: string | null; room?: string; board?: string; bookingId?: string; confirmation?: string; mode?: 'sandbox' | 'live'; refundable?: boolean };
  };
  amount: number | null;
  paid_by: string | null;
  sort: number;
  created_at: string;
  updated_at: string;
};

export type TicketFields = {
  kind?: BookingKind;
  operator?: string;
  from?: string;
  to?: string;
  date?: string;
  depart?: string;
  arrive?: string;
  seats?: string;
  pnr?: string;
  amount?: number;
  passengers?: number;
};

export type Expense = {
  id: string;
  trip_id: string;
  title: string;
  category: 'food' | 'travel' | 'stay' | 'activity' | 'other';
  amount: number;
  paid_by: string;
  split: { user_id: string; share: number }[];
  /** How it was split; older expenses are equal splits. */
  split_kind?: 'equal' | 'shares' | 'exact';
  created_by: string;
  created_at: string;
};

/** Someone in the trip who hasn't joined the app yet; their id stands in for a user id in expense splits. */
export type TripPerson = { id: string; trip_id: string; name: string; created_by: string; claimed_by: string | null; created_at: string };

export type Settlement = { id: string; trip_id: string; from_user: string; to_user: string; amount: number; marked_by: string; created_at: string };
