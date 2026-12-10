import type { ProfileRole } from "@barkoul/domain";

export interface OwnerConsoleProps {
  user: { id: string } | null;
  profileRole: ProfileRole | null;
  profileLoading: boolean;
  profileError: string;
  onRefreshRole: () => void;
  onSignOut: () => void;
  onSignInWithPasskey: () => void;
  passkeyBusy: boolean;
  passkeyMessage: string;
}

export interface ProfileRow { id: string; full_name: string | null; phone: string | null; role: string; created_at: string; }
export interface CargoRow {
  id: number; title: string; origin_city: string; destination_city: string;
  goods_type?: string | null; weight_text?: string | null; truck_type?: string | null;
  loading_date?: string | null; offered_price_mad?: number | null; status: string;
  created_at: string; owner_id?: string; owner?: ProfileRow | null;
}
export interface TripRow {
  id: number; cargo_id: number; owner_id: string; driver_id: string;
  agreed_price_mad: number | null; status: string; last_latitude: number | null;
  last_longitude: number | null; location_updated_at: string | null; created_at: string;
  owner?: ProfileRow | null; driver?: ProfileRow | null; cargo?: CargoRow | null;
}
export interface DocumentRow {
  id: number; driver_id: string; document_type: string; storage_path: string;
  review_status: "pending" | "verified" | "rejected"; uploaded_at: string; signed_url?: string;
}
export interface NegotiationRow {
  id: number; cargo_id: number; proposer_id: string; proposed_price_mad: number;
  message: string | null; status: string; created_at: string;
  proposer?: ProfileRow | null; cargo?: CargoRow | null;
}
export interface CommissionRow {
  id: number; trip_id: number; payer_id: string; payer_role: "owner" | "driver";
  amount_mad: number; status: "due" | "paid" | "waived"; payment_method: string | null;
  payment_reference: string | null; created_at: string;
}
export interface RoleRequestRow {
  id: number; user_id: string; requested_role: "driver" | "owner";
  status: "pending" | "approved" | "rejected"; created_at: string;
}
export interface AuditRow {
  id: number; admin_id: string | null; action: string;
  target_table: string | null; target_id: string | null; created_at: string;
}
export interface OwnerSnapshot {
  profiles: ProfileRow[]; cargos: CargoRow[]; trips: TripRow[];
  negotiations: NegotiationRow[]; commission_charges: CommissionRow[];
  driver_documents: DocumentRow[]; role_requests: RoleRequestRow[]; audit_log: AuditRow[];
}
export interface OwnerAccount extends ProfileRow {}
