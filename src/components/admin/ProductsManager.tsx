'use client';

import { useEffect, useState } from 'react';
import { ACCOUNT_FULFILLMENT_TYPE_LABEL, AccountFulfillmentType, Product, ProductVariant } from '@/lib/types';
import { PRODUCT_CATEGORIES, ProductCategory } from '@/lib/catalog';
import { formatEGP } from '@/lib/format';

type VariantFormState = {
  clientKey: string;
  id?: string;
  name: string;
  short_description: string;
  description: string;
  duration: string;
  price_egp: number;
  fulfillment_time: string;
  what_you_receive: string;
  conditions: string;
  name_ar: string;
  short_description_ar: string;
  description_ar: string;
  duration_ar: string;
  fulfillment_time_ar: string;
  what_you_receive_ar: string;
  conditions_ar: string;
  active: boolean;
  display_position: number;
};

type ProductFormState = {
  name: string;
  slug: string;
  short_description: string;
  description: string;
  duration: string;
  price_egp: number;
  image_url: string | null;
  fulfillment_time: string;
  what_you_receive: string;
  conditions: string;
  name_ar: string;
  short_description_ar: string;
  description_ar: string;
  duration_ar: string;
  fulfillment_time_ar: string;
  what_you_receive_ar: string;
  conditions_ar: string;
  active: boolean;
  featured: boolean;
  category: ProductCategory;
  max_quantity: number;
  account_fulfillment_type: AccountFulfillmentType;
  display_position: number;
  variants: VariantFormState[];
};

const EMPTY_FORM: ProductFormState = {
  name: '', slug: '', short_description: '', description: '', duration: '1 month', price_egp: 1,
  image_url: '', fulfillment_time: '10–30 minutes after payment verification', what_you_receive: '', conditions: '',
  name_ar: '', short_description_ar: '', description_ar: '', duration_ar: '', fulfillment_time_ar: '', what_you_receive_ar: '', conditions_ar: '',
  active: true, featured: false, category: 'Others', max_quantity: 10, account_fulfillment_type: 'both', display_position: 0, variants: [],
};

function variantFromForm(product: ProductFormState): VariantFormState {
  return {
    clientKey: crypto.randomUUID(), name: '', short_description: '', description: '', duration: product.duration || '1 month',
    price_egp: product.price_egp || 1, fulfillment_time: product.fulfillment_time || '10–30 minutes after payment verification',
    what_you_receive: product.what_you_receive || '', conditions: product.conditions || '',
    name_ar: '', short_description_ar: '', description_ar: '', duration_ar: product.duration_ar || '',
    fulfillment_time_ar: product.fulfillment_time_ar || '', what_you_receive_ar: product.what_you_receive_ar || '', conditions_ar: product.conditions_ar || '',
    active: true, display_position: product.variants.length,
  };
}

function variantToForm(variant: ProductVariant): VariantFormState {
  return {
    clientKey: variant.id, id: variant.id, name: variant.name, short_description: variant.short_description ?? '',
    description: variant.description ?? '', duration: variant.duration, price_egp: Number(variant.price_egp),
    fulfillment_time: variant.fulfillment_time, what_you_receive: variant.what_you_receive ?? '', conditions: variant.conditions ?? '',
    name_ar: variant.name_ar ?? '', short_description_ar: variant.short_description_ar ?? '',
    description_ar: variant.description_ar ?? '', duration_ar: variant.duration_ar ?? '',
    fulfillment_time_ar: variant.fulfillment_time_ar ?? '', what_you_receive_ar: variant.what_you_receive_ar ?? '',
    conditions_ar: variant.conditions_ar ?? '',
    active: variant.active, display_position: variant.display_position,
  };
}

export function ProductsManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingUploadedUrl, setPendingUploadedUrl] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/products', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not load products.');
      setProducts(data.products ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/products', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? 'Could not load products.');
        if (!cancelled) setProducts(data.products ?? []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load products.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  function startEdit(product: Product) {
    if (pendingUploadedUrl) cleanupUpload(pendingUploadedUrl);
    setPendingUploadedUrl(null);
    setEditingId(product.id);
    setSlugEdited(true);
    setError(null);
    setForm({
      name: product.name, slug: product.slug, short_description: product.short_description, description: product.description,
      duration: product.duration, price_egp: Number(product.base_price_egp ?? product.price_egp), image_url: product.image_url,
      fulfillment_time: product.fulfillment_time, what_you_receive: product.what_you_receive, conditions: product.conditions ?? '',
      name_ar: product.name_ar ?? '', short_description_ar: product.short_description_ar ?? '',
      description_ar: product.description_ar ?? '', duration_ar: product.duration_ar ?? '',
      fulfillment_time_ar: product.fulfillment_time_ar ?? '', what_you_receive_ar: product.what_you_receive_ar ?? '',
      conditions_ar: product.conditions_ar ?? '',
      active: product.active, featured: product.featured, category: product.category ?? 'Others', max_quantity: product.max_quantity,
      account_fulfillment_type: product.account_fulfillment_type ?? 'both',
      display_position: product.display_position, variants: (product.variants ?? []).map(variantToForm),
    });
  }

  async function handleImageUpload(file: File) {
    setUploading(true); setError(null);
    const body = new FormData(); body.append('file', file);
    const res = await fetch('/api/admin/products/upload', { method: 'POST', body });
    const data = await res.json(); setUploading(false);
    if (!res.ok) { setError(data.error ?? 'Could not upload the image.'); return; }
    if (pendingUploadedUrl) await cleanupUpload(pendingUploadedUrl);
    setPendingUploadedUrl(data.url);
    setForm((prev) => ({ ...prev, image_url: data.url }));
  }

  function startCreate() {
    if (pendingUploadedUrl) cleanupUpload(pendingUploadedUrl);
    setPendingUploadedUrl(null); setEditingId('new'); setSlugEdited(false); setError(null); setForm({ ...EMPTY_FORM, variants: [] });
  }

  function addVariant() {
    setForm((prev) => ({ ...prev, variants: [...prev.variants, variantFromForm(prev)] }));
  }

  function updateVariant(index: number, changes: Partial<VariantFormState>) {
    setForm((prev) => ({ ...prev, variants: prev.variants.map((variant, i) => i === index ? { ...variant, ...changes } : variant) }));
  }

  function removeVariant(index: number) {
    setForm((prev) => {
      const current = prev.variants[index];
      if (!current) return prev;
      // Existing options are archived rather than deleted so historic orders
      // keep a valid foreign-key target. New unsaved options can be removed.
      if (current.id) {
        return { ...prev, variants: prev.variants.map((variant, i) => i === index ? { ...variant, active: false } : variant) };
      }
      return { ...prev, variants: prev.variants.filter((_, i) => i !== index) };
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(null);
    const url = editingId === 'new' ? '/api/admin/products' : `/api/admin/products/${editingId}`;
    const method = editingId === 'new' ? 'POST' : 'PATCH';
    const variants = form.variants.map(({ clientKey, ...variant }) => {
      void clientKey;
      return ({
      ...variant,
      price_egp: Number(variant.price_egp),
      display_position: Number(variant.display_position),
      conditions: variant.conditions || null,
      name_ar: variant.name_ar.trim() || null,
      short_description_ar: variant.short_description_ar.trim() || null,
      description_ar: variant.description_ar.trim() || null,
      duration_ar: variant.duration_ar.trim() || null,
      fulfillment_time_ar: variant.fulfillment_time_ar.trim() || null,
      what_you_receive_ar: variant.what_you_receive_ar.trim() || null,
      conditions_ar: variant.conditions_ar.trim() || null,
    });
    });

    const res = await fetch(url, {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        variants,
        price_egp: Number(form.price_egp),
        max_quantity: Number(form.max_quantity),
        display_position: Number(form.display_position),
        image_url: form.image_url || null,
        conditions: form.conditions || null,
        name_ar: form.name_ar.trim() || null,
        short_description_ar: form.short_description_ar.trim() || null,
        description_ar: form.description_ar.trim() || null,
        duration_ar: form.duration_ar.trim() || null,
        fulfillment_time_ar: form.fulfillment_time_ar.trim() || null,
        what_you_receive_ar: form.what_you_receive_ar.trim() || null,
        conditions_ar: form.conditions_ar.trim() || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const fieldErrors = data?.issues?.fieldErrors as Record<string, string[] | undefined> | undefined;
      const firstFieldError = fieldErrors ? Object.entries(fieldErrors).find(([, messages]) => messages?.length) : undefined;
      const detailedMessage = firstFieldError ? `${humanizeField(firstFieldError[0])}: ${firstFieldError[1]?.[0]}` : Array.isArray(data?.issues?.formErrors) && data.issues.formErrors[0] ? data.issues.formErrors[0] : null;
      setError(detailedMessage ?? data.error ?? 'Could not save the product.'); setSaving(false); return;
    }
    setPendingUploadedUrl(null); setEditingId(null); setSaving(false); load();
  }

  async function cleanupUpload(url: string) {
    await fetch('/api/admin/products/upload', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => {});
  }
  async function cancelEditing() { if (pendingUploadedUrl) await cleanupUpload(pendingUploadedUrl); setPendingUploadedUrl(null); setEditingId(null); }
  async function handleDeactivate(id: string) { await fetch(`/api/admin/products/${id}`, { method: 'DELETE' }); load(); }

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div><h1 className="text-2xl font-extrabold tracking-tight text-ink">Products</h1><p className="mt-1 text-xs text-ink-soft">Create one app, then add as many subscription options as it needs.</p></div>
        <button onClick={startCreate} className="btn-primary px-4 py-2 text-sm">New product</button>
      </div>

      {editingId && (
        <form onSubmit={handleSave} className="card mt-6 grid gap-4 bg-recessed/25 p-5 sm:grid-cols-2 sm:p-6">
          <div className="sm:col-span-2"><p className="text-xs font-medium text-accent">App details</p><h2 className="mt-0.5 text-lg font-semibold text-ink">{editingId === 'new' ? 'Create product' : 'Edit product'}</h2></div>
          <TextField label="Name" value={form.name} onChange={(v) => setForm((prev) => ({ ...prev, name: v, slug: editingId === 'new' && !slugEdited ? slugify(v) : prev.slug }))} maxLength={120} />
          <TextField label="Slug" value={form.slug} onChange={(v) => { setSlugEdited(true); setForm((prev) => ({ ...prev, slug: slugify(v) })); }} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={120} hint="URL value, for example chatgpt-plus." />
          <TextField label="Short description" value={form.short_description} onChange={(v) => setForm({ ...form, short_description: v })} full maxLength={200} />
          <TextArea label="General app description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} full />
          <label className="block text-sm font-medium text-ink">Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as typeof form.category })} className="input mt-1">{PRODUCT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>
          <TextField label="Default duration" value={form.duration} onChange={(v) => setForm({ ...form, duration: v })} maxLength={60} />
          <TextField label={form.variants.some((variant) => variant.active) ? 'Base price (EGP)' : 'Price (EGP)'} type="number" value={String(form.price_egp)} onChange={(v) => setForm({ ...form, price_egp: Number(v) })} min={1} step="0.01" hint={form.variants.some((variant) => variant.active) ? 'Kept as the fallback price. The storefront displays the cheapest active option while plans are active.' : 'Customer-facing EGP price when there are no active options.'} />
          <TextField label="Max quantity per order" type="number" value={String(form.max_quantity)} onChange={(v) => setForm({ ...form, max_quantity: Math.max(1, Number(v) || 1) })} min={1} max={1000} step="1" />
          <label className="block text-sm font-medium text-ink">
            Account fulfillment type
            <select
              value={form.account_fulfillment_type}
              onChange={(e) => setForm({ ...form, account_fulfillment_type: e.target.value as AccountFulfillmentType })}
              className="input mt-1"
            >
              <option value="both">Both (New or Existing)</option>
              <option value="new_only">New account only</option>
              <option value="existing_only">Existing account only</option>
            </select>
            <span className="mt-1 block text-xs font-normal text-ink-soft">Controls which account setup option customers see before checkout.</span>
          </label>
          <TextField label="Display position" type="number" value={String(form.display_position)} onChange={(v) => setForm({ ...form, display_position: Math.max(0, Number(v) || 0) })} min={0} max={100000} step="1" />
          <TextField label="Default fulfillment time" value={form.fulfillment_time} onChange={(v) => setForm({ ...form, fulfillment_time: v })} full maxLength={120} />

          <div className="sm:col-span-2"><p className="text-sm font-medium text-ink">Product image</p><div className="mt-2 flex flex-wrap items-center gap-4">{form.image_url && <>
            {/* Product images use admin-configured Supabase URLs, so native img avoids hard-coding remote hosts in next/image. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={form.image_url} alt="" className="h-16 w-16 rounded-xl border border-line object-cover" /></>}<label className="cursor-pointer rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-recessed/60">{uploading ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; if (file) handleImageUpload(file); e.target.value = ''; }} /></label>{form.image_url && <button type="button" onClick={async () => { if (pendingUploadedUrl) await cleanupUpload(pendingUploadedUrl); setPendingUploadedUrl(null); setForm((prev) => ({ ...prev, image_url: '' })); }} className="text-xs font-semibold text-danger hover:underline">Remove</button>}</div><p className="mt-1 text-xs text-ink-soft">PNG, JPEG, or WebP. Max 5MB.</p></div>
          <TextArea label="Default: what the customer receives" value={form.what_you_receive} onChange={(v) => setForm({ ...form, what_you_receive: v })} full />
          <TextArea label="Default conditions (optional)" value={form.conditions} onChange={(v) => setForm({ ...form, conditions: v })} full />

          <div className="sm:col-span-2 rounded-xl border border-accent/25 bg-accent-pale/25 p-4">
            <p className="text-xs font-semibold text-accent-bright">Arabic Translations (Optional)</p>
            <p className="mt-0.5 text-[11px] text-ink-soft">Shown on the customer site when switched to Arabic. Leave blank to use automatic Arabic fallbacks.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2" dir="rtl">
              <TextField label="الاسم بالعربي (Name AR)" value={form.name_ar} onChange={(v) => setForm({ ...form, name_ar: v })} maxLength={140} required={false} />
              <TextField label="المدة بالعربي (Duration AR)" value={form.duration_ar} onChange={(v) => setForm({ ...form, duration_ar: v })} maxLength={80} required={false} />
              <TextField label="وصف مختصر بالعربي (Short description AR)" value={form.short_description_ar} onChange={(v) => setForm({ ...form, short_description_ar: v })} full maxLength={240} required={false} />
              <TextArea label="الوصف الكامل بالعربي (Description AR)" value={form.description_ar} onChange={(v) => setForm({ ...form, description_ar: v })} full />
              <TextField label="وقت التنفيذ بالعربي (Fulfillment time AR)" value={form.fulfillment_time_ar} onChange={(v) => setForm({ ...form, fulfillment_time_ar: v })} full maxLength={160} required={false} />
              <TextArea label="اللي هتستلمه بالعربي (What you receive AR)" value={form.what_you_receive_ar} onChange={(v) => setForm({ ...form, what_you_receive_ar: v })} full />
              <TextArea label="الشروط بالعربي (Conditions AR)" value={form.conditions_ar} onChange={(v) => setForm({ ...form, conditions_ar: v })} full />
            </div>
          </div>

          <div className="sm:col-span-2 mt-2 rounded-xl border border-line-strong bg-recessed/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-medium text-accent">Subscription options</p><h3 className="mt-0.5 text-base font-semibold text-ink">Plans under this product</h3><p className="mt-1 max-w-2xl text-xs leading-5 text-ink-soft">Optional. Add any number of plans. Each plan can have its own name, EGP price, description, duration and delivery details. Customers choose from a dropdown on the product page.</p></div><button type="button" onClick={addVariant} className="btn-secondary px-3.5 py-2 text-xs">+ Add option</button></div>

            {form.variants.length === 0 ? <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface p-5 text-center text-xs text-ink-soft">No options yet. This product will use the default price and details above.</div> : <div className="mt-4 space-y-4">{form.variants.map((variant, index) => (
              <div key={variant.clientKey} className="rounded-xl border border-line bg-surface p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3"><div><span className="rounded-md bg-accent-pale px-2.5 py-1 text-[11px] font-semibold text-accent-ink">Option {index + 1}</span>{variant.id && !variant.active && <span className="ml-2 rounded-md bg-recessed px-2 py-1 text-[11px] font-medium text-ink-soft">Inactive</span>}</div><button type="button" onClick={() => removeVariant(index)} disabled={Boolean(variant.id && !variant.active)} className="text-xs font-semibold text-danger hover:underline disabled:cursor-default disabled:text-ink-soft disabled:no-underline">{variant.id ? (variant.active ? 'Archive' : 'Archived') : 'Remove'}</button></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <TextField label="Option name" value={variant.name} onChange={(v) => updateVariant(index, { name: v })} maxLength={100} hint="Example: Plus · 1 Month" />
                  <TextField label="Price (EGP)" type="number" value={String(variant.price_egp)} onChange={(v) => updateVariant(index, { price_egp: Number(v) })} min={1} step="0.01" />
                  <TextField label="Duration" value={variant.duration} onChange={(v) => updateVariant(index, { duration: v })} maxLength={60} />
                  <TextField label="Display position" type="number" value={String(variant.display_position)} onChange={(v) => updateVariant(index, { display_position: Math.max(0, Number(v) || 0) })} min={0} step="1" />
                  <TextField label="Short plan description (optional)" value={variant.short_description} onChange={(v) => updateVariant(index, { short_description: v })} full maxLength={200} required={false} />
                  <TextArea label="Full plan description (optional)" value={variant.description} onChange={(v) => updateVariant(index, { description: v })} full />
                  <TextField label="Fulfillment time" value={variant.fulfillment_time} onChange={(v) => updateVariant(index, { fulfillment_time: v })} full maxLength={120} />
                  <TextArea label="What this plan includes" value={variant.what_you_receive} onChange={(v) => updateVariant(index, { what_you_receive: v })} full />
                  <TextArea label="Plan conditions (optional)" value={variant.conditions} onChange={(v) => updateVariant(index, { conditions: v })} full />
                  <div className="sm:col-span-2 rounded-lg border border-accent/20 bg-accent-pale/20 p-3">
                    <p className="text-[11px] font-semibold text-accent-bright">Arabic Translations (Optional)</p>
                    <div className="mt-2 grid gap-2.5 sm:grid-cols-2" dir="rtl">
                      <TextField label="اسم الخيار بالعربي" value={variant.name_ar} onChange={(v) => updateVariant(index, { name_ar: v })} maxLength={120} required={false} />
                      <TextField label="المدة بالعربي" value={variant.duration_ar} onChange={(v) => updateVariant(index, { duration_ar: v })} maxLength={80} required={false} />
                      <TextField label="وصف مختصر بالعربي" value={variant.short_description_ar} onChange={(v) => updateVariant(index, { short_description_ar: v })} full maxLength={240} required={false} />
                      <TextArea label="الوصف الكامل بالعربي" value={variant.description_ar} onChange={(v) => updateVariant(index, { description_ar: v })} full />
                      <TextField label="وقت التنفيذ بالعربي" value={variant.fulfillment_time_ar} onChange={(v) => updateVariant(index, { fulfillment_time_ar: v })} full maxLength={160} required={false} />
                      <TextArea label="محتويات الخيار بالعربي" value={variant.what_you_receive_ar} onChange={(v) => updateVariant(index, { what_you_receive_ar: v })} full />
                      <TextArea label="الشروط بالعربي" value={variant.conditions_ar} onChange={(v) => updateVariant(index, { conditions_ar: v })} full />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium text-ink"><input type="checkbox" checked={variant.active} onChange={(e) => updateVariant(index, { active: e.target.checked })} /> Active option</label>
                </div>
              </div>
            ))}</div>}
          </div>

          <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Active (visible on the site)</label>
          <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Featured on homepage</label>
          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm font-medium text-danger sm:col-span-2">{error}</p>}
          <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">{saving ? 'Saving…' : 'Save product'}</button><button type="button" onClick={cancelEditing} className="btn-secondary px-5 py-2.5 text-sm">Cancel</button></div>
        </form>
      )}

      <div className="card mt-6 overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead className="bg-recessed text-left text-xs uppercase tracking-wide text-ink-muted"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Options</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-line">
        {!loading && products.map((product) => { const activeOptions = (product.variants ?? []).filter((variant) => variant.active); const acctType = product.account_fulfillment_type ?? 'both'; return <tr key={product.id}><td className="px-4 py-3 text-ink"><span className="flex items-center gap-3">{product.image_url ? <>
          {/* Product images are admin-provided Supabase URLs; native img is intentional here. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.image_url} alt="" className="h-9 w-9 rounded-lg object-cover" /></> : <span className="h-9 w-9 rounded-lg bg-recessed" />}<span><span className="block font-semibold">{product.name}{product.featured && ' ★'}</span><span className="block text-[11px] text-ink-muted">{ACCOUNT_FULFILLMENT_TYPE_LABEL[acctType]}</span></span></span></td><td className="px-4 py-3 text-ink-soft tabular">{activeOptions.length ? `From ${formatEGP(product.price_egp)}` : formatEGP(product.price_egp)}</td><td className="px-4 py-3 text-ink-soft tabular">{activeOptions.length ? `${activeOptions.length} active` : 'Single price'}</td><td className="px-4 py-3 text-ink-soft">{product.active ? 'Active' : 'Inactive'}</td><td className="px-4 py-3 text-right"><button onClick={() => startEdit(product)} className="font-semibold text-accent hover:underline">Edit</button>{product.active && <button onClick={() => handleDeactivate(product.id)} className="ml-4 text-danger hover:underline">Deactivate</button>}</td></tr>; })}
        {loading && <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-soft">Loading…</td></tr>}
        {!loading && products.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-soft">No products yet.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

function humanizeField(field: string) { return field.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function slugify(value: string) { return value.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-'); }

function TextField({ label, value, onChange, type = 'text', full = false, min, max, step, pattern, maxLength, hint, required = true }: { label: string; value: string; onChange: (v: string) => void; type?: string; full?: boolean; min?: number; max?: number; step?: string; pattern?: string; maxLength?: number; hint?: string; required?: boolean }) {
  return <label className={`block text-sm font-medium text-ink ${full ? 'sm:col-span-2' : ''}`}>{label}<input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} min={min} max={max} step={step} pattern={pattern} maxLength={maxLength} className="input mt-1" />{hint && <span className="mt-1 block text-xs font-normal text-ink-soft">{hint}</span>}</label>;
}
function TextArea({ label, value, onChange, full = false }: { label: string; value: string; onChange: (v: string) => void; full?: boolean }) {
  return <label className={`block text-sm font-medium text-ink ${full ? 'sm:col-span-2' : ''}`}>{label}<textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="input mt-1" /></label>;
}
