import { createAdminClient } from './supabase/admin';

export interface CouponQuote {
  valid: boolean;
  code?: string;
  couponId?: string;
  discountEgp: number;
  totalEgp: number;
  message?: string;
}

export async function quoteCoupon({
  code,
  subtotalEgp,
  customerEmail,
}: {
  code?: string | null;
  subtotalEgp: number;
  customerEmail?: string | null;
}): Promise<CouponQuote> {
  const normalized = code?.trim().toUpperCase();
  if (!normalized) return { valid: true, discountEgp: 0, totalEgp: subtotalEgp };

  const supabase = createAdminClient();
  const { data: coupon } = await supabase
    .from('coupons')
    .select('*')
    .ilike('code', normalized)
    .eq('active', true)
    .maybeSingle();

  if (!coupon) return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'Coupon not found or inactive.' };

  const now = Date.now();
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) {
    return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'This coupon is not active yet.' };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= now) {
    return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'This coupon has expired.' };
  }
  if (subtotalEgp < Number(coupon.min_subtotal_egp ?? 0)) {
    return {
      valid: false,
      discountEgp: 0,
      totalEgp: subtotalEgp,
      message: `Minimum order for this coupon is EGP ${Number(coupon.min_subtotal_egp).toFixed(2)}.`,
    };
  }

  if (coupon.max_redemptions) {
    const { count } = await supabase
      .from('coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_id', coupon.id)
      .is('reversed_at', null);
    if ((count ?? 0) >= coupon.max_redemptions) {
      return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'This coupon has reached its usage limit.' };
    }
  }

  if (coupon.per_customer_limit && customerEmail) {
    const { count } = await supabase
      .from('coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_id', coupon.id)
      .ilike('customer_email', customerEmail.trim())
      .is('reversed_at', null);
    if ((count ?? 0) >= coupon.per_customer_limit) {
      return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'You have already used this coupon the maximum number of times.' };
    }
  }

  let discount = coupon.discount_type === 'percent'
    ? subtotalEgp * (Number(coupon.discount_value) / 100)
    : Number(coupon.discount_value);
  if (coupon.max_discount_egp != null) discount = Math.min(discount, Number(coupon.max_discount_egp));
  // Payly uses manual InstaPay/Telda transfers, so every order must retain
  // a positive payable amount. A 100%/oversized coupon is safely capped at
  // subtotal - EGP 1 rather than creating an order that can never be paid.
  const maxAllowedDiscount = Math.max(0, Math.round((subtotalEgp - 1) * 100) / 100);
  discount = Math.min(maxAllowedDiscount, Math.max(0, Math.round(discount * 100) / 100));
  const total = Math.round((subtotalEgp - discount) * 100) / 100;

  if (total < 1) {
    return { valid: false, discountEgp: 0, totalEgp: subtotalEgp, message: 'The final payable total must be at least EGP 1.' };
  }

  return { valid: true, code: coupon.code, couponId: coupon.id, discountEgp: discount, totalEgp: total };
}
