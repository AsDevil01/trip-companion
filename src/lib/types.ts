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
  note?: string;
  best?: boolean;
};

export type StayOption = {
  name: string;
  kind: string;
  area: string;
  price_per_night: number;
  rooms: number;
  note?: string;
  best?: boolean;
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
};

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

export type Message = {
  id: string;
  trip_id: string;
  user_id: string | null;
  kind: 'user' | 'ai' | 'system' | 'proposal';
  body: string | null;
  payload: (Partial<Proposal> & { basis?: string; asked?: string; private?: boolean }) | null;
  visible_to: string | null;
  created_at: string;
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
    ticket?: TicketFields;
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
  created_by: string;
  created_at: string;
};

export type Settlement = { id: string; trip_id: string; from_user: string; to_user: string; amount: number; marked_by: string; created_at: string };
