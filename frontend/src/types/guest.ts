export interface Guest {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  identityNumber: string | null;
  address: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GuestWithCount extends Guest {
  _count: { reservations: number };
}

export interface GuestInput {
  fullName: string;
  email?: string | null;
  phone: string;
  identityNumber?: string | null;
  address?: string | null;
}

export interface GuestListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface GuestListResult {
  guests: GuestWithCount[];
  meta?: GuestListMeta;
}
