// Shared app types (replaces the old generated Supabase types).

export type AppRole = 'advocate' | 'clerk' | 'admin';

export type OrderStatus =
  | 'payment_pending'
  | 'pending'
  | 'assigned'
  | 'in_process'
  | 'proof_uploaded'
  | 'completed'
  | 'payment_initiated'
  | 'payment_received'
  | 'payment_verification_pending'
  | 'payment_verified'
  | 'payment_failed'
  | 'clerk_not_assigned'
  | 'clerk_assigned'
  | 'work_in_progress'
  | 'work_delayed'
  | 'work_completed'
  | 'under_review'
  | 'order_closed'
  | 'order_cancelled'
  | 'refund_initiated'
  | 'refund_pending'
  | 'refund_approved'
  | 'refund_rejected'
  | 'refunded'
  | (string & {});

/** Mirrors the shape the old code read from `Database['public']['Enums']`. */
export type Database = {
  public: {
    Enums: {
      order_status: OrderStatus;
      app_role: AppRole;
    };
  };
};
