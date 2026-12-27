'use client';

import { useEffect, useState } from 'react';
import { formatEGP } from '@/lib/format';

type CouponRow = {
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
  active: boolean;
  redemption_count: number;
};

type CouponForm = {
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_subtotal_egp: number;
  max_discount_egp: string;
  starts_at: string;
  expires_at: string;
  max_redemptions: string;
  per_customer_limit: string;
  active: boolean;
};

const EMPTY: CouponForm = {
  code: '',
  discount_type: 'percent',
  discount_value: 10,
  min_subtotal_egp: 0,
  max_discount_egp: '',
  starts_at: '',
  expires_at: '',
  max_redemptions: '',
  per_customer_limit: '',
  active: true,
};

export function CouponsManager() {
  const [rows, setRows] = useState<CouponRow[]>([]);
  const [form, setForm] = useState<CouponForm>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function load() {
    const r = await fetch('/api/admin/coupons', { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    setRows(d.coupons ?? []);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetch('/api/admin/coupons', { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!cancelled) setRows(d.coupons ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setActionError(null);
    const toIso = (v: string) => (v ? new Date(v).toISOString() : null);
    const r = await fetch('/api/admin/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: form.code,
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        min_subtotal_egp: Number(form.min_subtotal_egp),
        max_discount_egp: form.max_discount_egp ? Number(form.max_discount_egp) : null,
        starts_at: toIso(form.starts_at),
        expires_at: toIso(form.expires_at),
        max_redemptions: form.max_redemptions ? Number(form.max_redemptions) : null,
        per_customer_limit: form.per_customer_limit ? Number(form.per_customer_limit) : null,
        active: form.active,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) {
      setError(d.error ?? 'Could not create coupon.');
      return;
    }
    setForm(EMPTY);
    load();
  }

  async function toggle(row: CouponRow) {
    setActionError(null);
    const r = await fetch(`/api/admin/coupons/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !row.active }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      setActionError(d.error ?? 'Could not update coupon.');
      return;
    }
    load();
  }

  async function removeCoupon(row: CouponRow) {
    setDeletingId(row.id);
    setActionError(null);
    const r = await fetch(`/api/admin/coupons/${row.id}`, { method: 'DELETE' });
    const d = await r.json().catch(() => ({}));
    setDeletingId(null);
    if (!r.ok) {
      setActionError(d.error ?? 'Could not remove coupon.');
      return;
    }
    setConfirmDeleteId(null);
    setRows((current) => current.filter((item) => item.id !== row.id));
    load();
  }

  return (
    <div>
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">Coupons</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Discounts change the EGP order total only. Payment is still made manually through InstaPay or Telda.
        </p>
      </div>

      <form onSubmit={create} className="card mt-6 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm text-ink-soft">
          Code
          <input
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            className="input mt-1.5"
            placeholder="SAVE10"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Type
          <select
            value={form.discount_type}
            onChange={(e) => setForm({ ...form, discount_type: e.target.value as 'percent' | 'fixed' })}
            className="input mt-1.5"
          >
            <option value="percent">Percent</option>
            <option value="fixed">Fixed EGP</option>
          </select>
        </label>
        <label className="text-sm text-ink-soft">
          Discount value
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            value={form.discount_value}
            onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })}
            className="input mt-1.5 tabular"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Minimum subtotal (EGP)
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.min_subtotal_egp}
            onChange={(e) => setForm({ ...form, min_subtotal_egp: Number(e.target.value) })}
            className="input mt-1.5 tabular"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Max discount (optional)
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.max_discount_egp}
            onChange={(e) => setForm({ ...form, max_discount_egp: e.target.value })}
            className="input mt-1.5 tabular"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Max redemptions
          <input
            type="number"
            min="1"
            value={form.max_redemptions}
            onChange={(e) => setForm({ ...form, max_redemptions: e.target.value })}
            className="input mt-1.5 tabular"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Per-customer limit
          <input
            type="number"
            min="1"
            value={form.per_customer_limit}
            onChange={(e) => setForm({ ...form, per_customer_limit: e.target.value })}
            className="input mt-1.5 tabular"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Starts at
          <input
            type="datetime-local"
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            className="input mt-1.5"
          />
        </label>
        <label className="text-sm text-ink-soft">
          Expires at
          <input
            type="datetime-local"
            value={form.expires_at}
            onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            className="input mt-1.5"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
            className="accent-accent"
          />
          Active
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2 text-sm text-danger sm:col-span-2 lg:col-span-3">
            {error}
          </p>
        )}
        <div className="sm:col-span-2 lg:col-span-3">
          <button disabled={saving} className="btn-primary">
            {saving ? 'Creating…' : 'Create coupon'}
          </button>
        </div>
      </form>

      {actionError && (
        <p role="alert" className="mt-5 rounded-lg border border-danger/30 bg-danger-bg px-4 py-2.5 text-sm text-danger">
          {actionError}
        </p>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {rows.map((r) => {
          const isConfirming = confirmDeleteId === r.id;
          const isDeleting = deletingId === r.id;
          return (
            <div key={r.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-bold tracking-wide text-ink tabular">{r.code}</p>
                  <p className="mt-1 text-sm text-ink-soft tabular">
                    {r.discount_type === 'percent' ? `${r.discount_value}% off` : `${formatEGP(r.discount_value)} off`} · {r.redemption_count} {r.redemption_count === 1 ? 'use' : 'uses'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(r)}
                  disabled={isDeleting}
                  className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                    r.active
                      ? 'border-accent/30 bg-accent-pale text-accent-bright hover:border-accent/60'
                      : 'border-line bg-recessed text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {r.active ? 'Active' : 'Inactive'}
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <p className="text-xs text-ink-muted tabular">
                  Min {formatEGP(r.min_subtotal_egp)}
                  {r.max_redemptions ? ` · max ${r.max_redemptions}` : ''}
                  {r.per_customer_limit ? ` · ${r.per_customer_limit}/customer` : ''}
                </p>
                {!isConfirming && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setConfirmDeleteId(r.id);
                    }}
                    className="text-xs font-semibold text-danger transition hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              {isConfirming && (
                <div className="mt-3 rounded-lg border border-danger/30 bg-danger-bg p-3">
                  <p className="text-xs leading-5 text-ink">
                    Remove <strong className="font-semibold text-danger tabular">{r.code}</strong> permanently?
                    {r.redemption_count > 0 && ' Past orders keep their saved discount totals.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => removeCoupon(r)}
                      className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-on-accent transition disabled:opacity-60"
                    >
                      {isDeleting ? 'Removing…' : 'Confirm remove'}
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteId(null)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {rows.length === 0 && <p className="text-sm text-ink-soft">No coupons yet.</p>}
      </div>
    </div>
  );
}
