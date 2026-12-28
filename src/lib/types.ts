export type OrderStatus =
  | 'pending_payment'
  | 'payment_verification'
  | 'payment_confirmed'
  | 'processing'
  | 'fulfilled'
  | 'completed'
  | 'cancelled'
  | 'refunded';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Pending payment',
  payment_verification: 'Payment verification',
  payment_confirmed: 'Payment confirmed',
  processing: 'Processing',
  fulfilled: 'Fulfilled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

export type PaymentMethod = 'instapay' | 'telda';

export type AccountFulfillmentType = 'both' | 'new_only' | 'existing_only';
export type CustomerAccountType = 'new' | 'existing';

export const ACCOUNT_FULFILLMENT_TYPE_LABEL: Record<AccountFulfillmentType, string> = {
  both: 'Both (customer chooses)',
  new_only: 'New account only',
  existing_only: 'Existing account only',
};

export const CUSTOMER_ACCOUNT_TYPE_LABEL: Record<CustomerAccountType, string> = {
  new: 'New account',
  existing: 'Activate on existing account',
};

export type ProductCategory =
  | 'Subscriptions'
  | 'Accounts'
  | 'In-Game Top-Ups'
  | 'Gift Cards'
  | 'AI & Productivity'
  | 'Entertainment'
  | 'Design & Creative'
  | 'Music & Audio'
  | 'Education'
  | 'Development'
  | 'Security'
  | 'Games'
  | 'Others';

export interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  short_description: string;
  description: string;
  duration: string;
  price_egp: number;
  fulfillment_time: string;
  what_you_receive: string;
  conditions: string | null;
  name_ar?: string | null;
  short_description_ar?: string | null;
  description_ar?: string | null;
  duration_ar?: string | null;
  fulfillment_time_ar?: string | null;
  what_you_receive_ar?: string | null;
  conditions_ar?: string | null;
  active: boolean;
  display_position: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  duration: string;
  price_egp: number;
  base_price_egp?: number;
  image_url: string | null;
  active: boolean;
  featured: boolean;
  category: ProductCategory;
  fulfillment_time: string;
  what_you_receive: string;
  conditions: string | null;
  name_ar?: string | null;
  short_description_ar?: string | null;
  description_ar?: string | null;
  duration_ar?: string | null;
  fulfillment_time_ar?: string | null;
  what_you_receive_ar?: string | null;
  conditions_ar?: string | null;
  // Payly is intentionally EGP-only (see SiteSettings.currency for the
  // single, site-wide currency) — there is no per-product currency field.
  // A max quantity a single order can buy of this product in one go.
  // Replaces the old hard-coded "max 10" in checkout; enforced by the API
  // and by a database trigger (see 0007_products_settings.sql), never
  // trusted from the client.
  max_quantity: number;
  // Controls whether the customer chooses New account, Existing account, or both.
  account_fulfillment_type: AccountFulfillmentType;
  // Lower sorts first. Lets admins control storefront ordering explicitly
  // instead of relying on featured + created_at.
  display_position: number;
  created_at: string;
  updated_at: string;
  variants?: ProductVariant[];
}

export interface Order {
  id: string;
  order_number: string;
  product_id: string;
  product_variant_id?: string | null;
  product_variant_name?: string | null;
  unit_price_egp?: number;
  account_type?: CustomerAccountType | null;
  customer_name: string;
  customer_email: string;
  customer_whatsapp: string;
  quantity: number;
  subtotal_egp?: number;
  discount_egp?: number;
  coupon_code?: string | null;
  referral_code?: string | null;
  total_egp: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  created_at: string;
  updated_at: string;
  product?: Product;
}

export type PaymentVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface Payment {
  id: string;
  order_id: string;
  method: PaymentMethod;
  expected_amount_egp: number;
  submitted_amount_egp: number;
  transaction_reference: string;
  // Private Supabase Storage object path — never a signed URL. Admins get a
  // short-lived signed URL on demand via /api/admin/payments/[id]/screenshot.
  screenshot_path: string | null;
  verification_status: PaymentVerificationStatus;
  rejection_reason: string | null;
  admin_note: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export type FulfillmentMethod =
  | 'account_invite'
  | 'activation_code'
  | 'gift_link'
  | 'subscription_activation'
  | 'manual_setup'
  | 'other';

export const FULFILLMENT_METHOD_LABEL: Record<FulfillmentMethod, string> = {
  account_invite: 'Account invite',
  activation_code: 'Activation code',
  gift_link: 'Gift link',
  subscription_activation: 'Subscription activation',
  manual_setup: 'Manual account setup',
  other: 'Other',
};

/**
 * Customer-facing fulfillment fields only. `admin_notes` deliberately does
 * NOT appear here — it is internal-only and must never be selected by a
 * customer-facing query (see fulfillments_owner_or_admin RLS comment).
 */
export interface PublicFulfillment {
  method: FulfillmentMethod | null;
  delivery_details: string | null;
  customer_instructions: string | null;
  fulfilled_at: string | null;
}

export interface Fulfillment extends PublicFulfillment {
  id: string;
  order_id: string;
  admin_notes: string | null;
  fulfilled_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface SiteSettings {
  brand_name: string;
  tagline: string;
  logo_url: string | null;
  currency: 'EGP';
  instapay_username: string;
  instapay_link: string;
  telda_username: string;
  // Checkout must never present, and the API/DB must never accept, a
  // payment method that's disabled here.
  instapay_enabled: boolean;
  telda_enabled: boolean;
  support_email: string;
  support_whatsapp: string;
  default_fulfillment_time: string;
  terms: string;
  refund_policy: string;
  privacy_policy: string;
  abandoned_order_reminders_enabled: boolean;
  abandoned_order_cancel_hours: number;
  legal_version: string;
}

export interface Review {
  id: string;
  product_id: string;
  order_id: string;
  customer_id: string;
  customer_name: string;
  rating: number;
  title: string | null;
  comment: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  updated_at: string;
}

export interface RefundRecord {
  id: string;
  order_id: string;
  amount_egp: number;
  method: 'instapay' | 'telda' | 'other';
  reference: string;
  reason: string;
  refunded_by: string;
  refunded_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_subtotal_egp: number;
  max_discount_egp: number | null;
  starts_at: string | null;
  expires_at: string | null;
  max_redemptions: number | null;
  per_customer_limit: number | null;
  restricted_email?: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatConversation {
  id: string;
  user_id: string | null;
  guest_session_id: string;
  visitor_name: string;
  visitor_email: string | null;
  status: 'open' | 'closed';
  unread_admin_count: number;
  created_at: string;
  updated_at: string;
  last_message?: string | null;
  last_message_at?: string | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_type: 'user' | 'admin';
  message: string;
  created_at: string;
}

export interface ProductRequest {
  id: string;
  user_id: string | null;
  guest_session_id: string | null;
  product_name: string;
  details: string | null;
  contact_info: string | null;
  status: 'new' | 'reviewed' | 'added';
  coupon_code?: string | null;
  coupon_id?: string | null;
  email_sent_at?: string | null;
  email_sent_to?: string | null;
  email_error?: string | null;
  created_at: string;
}
