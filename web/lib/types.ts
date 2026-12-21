export type Edition = {
  id: string;
  slug: string;
  name: string;
  number: number | null;
  tagline: string | null;
  status: 'draft' | 'published' | 'voting_open' | 'voting_closed' | 'archived';
  opensAt: string | null;
  closesAt: string | null;
  showResults: boolean;
  contactEmail: string | null;
  contactPhone: string | null;
  contactAddress: string | null;
};

export type Category = { slug: string; name: string; short: string };

export type Nominee = {
  id: string;
  code: string;
  slug: string;
  name: string;
  nickname: string;
  category: string;
  school: string;
  grade: string;
  specialty: string;
  bio: string;
  image: string | null;
  votes: number;
  winner: boolean;
};

export type Pack = { votes: number; price: number };
export type Pricing = { packs: Pack[]; unitPrice: number | null; min: number; max: number; preferred: number };
export type Sponsor = { name: string; tier: string | null; url: string | null };

export type Catalogue = {
  edition: Edition;
  categories: Category[];
  nominees: Nominee[];
  pricing: Pricing;
  sponsors: Sponsor[];
  readAt: number;
};

export type MyOrder = {
  order_id: string;
  reference: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded' | 'disputed';
  a_verifier: boolean;
  amount: number;
  votes: number;
  voix_creditees: boolean;
  nomination_id: string;
  nominee_name: string;
  operator: string | null;
  created_at: string;
  paid_at: string | null;
};
