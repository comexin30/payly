'use client';

import { useEffect, useState } from 'react';
import { SiteSettings } from '@/lib/types';

export function SettingsForm() {
  const [form, setForm] = useState<SiteSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingLogoUrl, setPendingLogoUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/settings', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.settings) throw new Error(data.error ?? 'Could not load settings.');
        if (!cancelled) setForm(data.settings);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load settings.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (!form) return <div className="card p-5"><p className="text-sm text-ink-soft">{error ?? 'Loading…'}</p>{error && <button type="button" onClick={() => window.location.reload()} className="btn-secondary mt-4 py-2">Try again</button>}</div>;

  function update<K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleLogoUpload(file: File) {
    setUploading(true);
    setError(null);
    const body = new FormData();
    body.append('file', file);
    const res = await fetch('/api/admin/settings/logo', { method: 'POST', body });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not upload the logo.');
      return;
    }
    if (pendingLogoUrl) await fetch('/api/admin/settings/logo', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: pendingLogoUrl }) }).catch(() => {});
    setPendingLogoUrl(data.url);
    update('logo_url', data.url);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const currentForm = form;
    if (!currentForm) {
      setError('Settings are not loaded yet.');
      return;
    }

    setSaving(true);
    if (currentForm.instapay_enabled && !currentForm.instapay_username.trim()) {
      setSaving(false); setError('Enter the InstaPay recipient before enabling InstaPay.'); return;
    }
    if (currentForm.telda_enabled && !currentForm.telda_username.trim()) {
      setSaving(false); setError('Enter the Telda recipient before enabling Telda.'); return;
    }

    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentForm),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(data.error ?? 'Could not save settings.');
      return;
    }
    setPendingLogoUrl(null);
    setMessage('Settings saved.');
  }

  return (
    <form onSubmit={handleSave} className="mt-6 max-w-2xl space-y-8">
      <Section title="Brand">
        <Field label="Brand name" value={form!.brand_name} onChange={(v) => update('brand_name', v)} />
        <Field label="Tagline" value={form!.tagline} onChange={(v) => update('tagline', v)} />
        <div>
          <p className="text-sm text-ink-soft">Logo</p>
          <div className="mt-2 flex items-center gap-4">
            {form!.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form!.logo_url} alt="" className="h-12 w-12 rounded border border-line object-contain bg-white" />
            )}
            <label className="cursor-pointer rounded border border-line px-4 py-2 text-sm text-ink-soft hover:bg-paper-dim focus-within:outline focus-within:outline-2 focus-within:outline-emerald-dark">
              {uploading ? 'Uploading…' : 'Upload logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoUpload(file);
                  e.target.value = '';
                }}
              />
            </label>
            {form!.logo_url && (
              <button type="button" onClick={async () => { if (pendingLogoUrl) await fetch('/api/admin/settings/logo', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: pendingLogoUrl }) }).catch(() => {}); setPendingLogoUrl(null); update('logo_url', null); }} className="text-xs text-danger hover:underline">
                Remove
              </button>
            )}
          </div>
        </div>
        <div className="text-sm text-ink-soft">Currency<div className="input mt-1 bg-paper-dim text-ink-soft">EGP (fixed)</div><p className="mt-1 text-xs">Payly is intentionally EGP-only.</p></div>
      </Section>

      <Section title="Payment methods">
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={form!.instapay_enabled}
            onChange={(e) => update('instapay_enabled', e.target.checked)}
          />
          InstaPay enabled at checkout
        </label>
        <Field label="InstaPay username" value={form!.instapay_username} onChange={(v) => update('instapay_username', v)} />
        <Field label="InstaPay payment link" value={form!.instapay_link} onChange={(v) => update('instapay_link', v)} />
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={form!.telda_enabled}
            onChange={(e) => update('telda_enabled', e.target.checked)}
          />
          Telda enabled at checkout
        </label>
        <Field label="Telda username" value={form!.telda_username} onChange={(v) => update('telda_username', v)} />
      </Section>

      <Section title="Support & abandoned orders">
        <Field label="Support email" value={form!.support_email} onChange={(v) => update('support_email', v)} />
        <Field label="Support WhatsApp" value={form!.support_whatsapp} onChange={(v) => update('support_whatsapp', v.replace(/\D/g, '').slice(0, 15))} />
        <Field
          label="Default fulfillment time"
          value={form!.default_fulfillment_time}
          onChange={(v) => update('default_fulfillment_time', v)}
        />
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" checked={form!.abandoned_order_reminders_enabled} onChange={(e) => update('abandoned_order_reminders_enabled', e.target.checked)} />
          Send abandoned-order email reminders (when email delivery is configured)
        </label>
        <label className="block text-sm text-ink-soft">
          Auto-cancel unpaid orders after (hours)
          <input type="number" min={6} max={168} value={form!.abandoned_order_cancel_hours} onChange={(e) => update('abandoned_order_cancel_hours', Math.max(6, Math.min(168, Number(e.target.value) || 24)))} className="input mt-1" />
          <span className="mt-1 block text-xs">Only orders still waiting for payment are affected. Submitted payments are never auto-cancelled.</span>
        </label>
      </Section>

      <Section title="Legal">
        <TextArea label="Terms of service" value={form!.terms} onChange={(v) => update('terms', v)} />
        <TextArea label="Refund policy" value={form!.refund_policy} onChange={(v) => update('refund_policy', v)} />
        <TextArea label="Privacy policy" value={form!.privacy_policy} onChange={(v) => update('privacy_policy', v)} />
        <label className="block text-sm font-medium text-ink">Legal version
          <input value={form!.legal_version} onChange={(e) => update('legal_version', e.target.value.slice(0, 40))} className="input mt-1" maxLength={40} required />
          <span className="mt-1 block text-xs font-normal text-ink-soft">Saved on each new order with the acceptance timestamp. Change this when you materially update Terms, Privacy, or Refund Policy.</span>
        </label>
      </Section>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p className="text-sm text-emerald-dark">{message}</p>}

      <button
        type="submit"
        disabled={saving}
        className="rounded bg-ink px-5 py-2.5 text-sm font-medium text-paper hover:bg-emerald-dark disabled:opacity-60"
      >
        {saving ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-medium text-ink">{title}</p>
      <div className="mt-3 space-y-4 border-t border-line pt-4">{children}</div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm text-ink-soft">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} className="input mt-1" />
    </label>
  );
}

function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm text-ink-soft">
      {label}
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={4} className="input mt-1" />
    </label>
  );
}
