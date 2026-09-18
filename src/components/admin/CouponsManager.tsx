'use client';

import { useEffect, useState } from 'react';
import { formatEGP } from '@/lib/format';

type CouponRow = { id:string; code:string; discount_type:'percent'|'fixed'; discount_value:number; min_subtotal_egp:number; max_discount_egp:number|null; starts_at:string|null; expires_at:string|null; max_redemptions:number|null; per_customer_limit:number|null; active:boolean; redemption_count:number };
type CouponForm = { code:string; discount_type:'percent'|'fixed'; discount_value:number; min_subtotal_egp:number; max_discount_egp:string; starts_at:string; expires_at:string; max_redemptions:string; per_customer_limit:string; active:boolean };
const EMPTY: CouponForm = { code:'', discount_type:'percent', discount_value:10, min_subtotal_egp:0, max_discount_egp:'', starts_at:'', expires_at:'', max_redemptions:'', per_customer_limit:'', active:true };

export function CouponsManager(){
  const [rows,setRows]=useState<CouponRow[]>([]); const [form,setForm]=useState<CouponForm>(EMPTY); const [saving,setSaving]=useState(false); const [error,setError]=useState<string|null>(null);
  async function load(){ const r=await fetch('/api/admin/coupons'); const d=await r.json(); setRows(d.coupons??[]); }
  useEffect(()=>{
    let cancelled=false;
    (async()=>{ const r=await fetch('/api/admin/coupons'); const d=await r.json(); if(!cancelled) setRows(d.coupons??[]); })();
    return ()=>{cancelled=true;};
  },[]);
  async function create(e:React.FormEvent){e.preventDefault();setSaving(true);setError(null); const toIso=(v:string)=>v?new Date(v).toISOString():null; const r=await fetch('/api/admin/coupons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:form.code,discount_type:form.discount_type,discount_value:Number(form.discount_value),min_subtotal_egp:Number(form.min_subtotal_egp),max_discount_egp:form.max_discount_egp?Number(form.max_discount_egp):null,starts_at:toIso(form.starts_at),expires_at:toIso(form.expires_at),max_redemptions:form.max_redemptions?Number(form.max_redemptions):null,per_customer_limit:form.per_customer_limit?Number(form.per_customer_limit):null,active:form.active})}); const d=await r.json();setSaving(false);if(!r.ok){setError(d.error??'Could not create coupon.');return;}setForm(EMPTY);load();}
  async function toggle(row:CouponRow){await fetch(`/api/admin/coupons/${row.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:!row.active})});load();}
  return <div><div><h1 className="text-2xl font-extrabold">Coupons</h1><p className="mt-1 text-sm text-ink-soft">Discounts change the EGP order total only. Payment is still made manually through InstaPay/Telda.</p></div>
    <form onSubmit={create} className="card mt-6 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm text-ink-soft">Code<input required value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})} className="input mt-1" placeholder="SAVE10"/></label>
      <label className="text-sm text-ink-soft">Type<select value={form.discount_type} onChange={e=>setForm({...form,discount_type:e.target.value as 'percent'|'fixed'})} className="input mt-1"><option value="percent">Percent</option><option value="fixed">Fixed EGP</option></select></label>
      <label className="text-sm text-ink-soft">Discount value<input type="number" min="0.01" step="0.01" required value={form.discount_value} onChange={e=>setForm({...form,discount_value:Number(e.target.value)})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Minimum subtotal (EGP)<input type="number" min="0" step="0.01" value={form.min_subtotal_egp} onChange={e=>setForm({...form,min_subtotal_egp:Number(e.target.value)})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Max discount (optional)<input type="number" min="0" step="0.01" value={form.max_discount_egp} onChange={e=>setForm({...form,max_discount_egp:e.target.value})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Max redemptions<input type="number" min="1" value={form.max_redemptions} onChange={e=>setForm({...form,max_redemptions:e.target.value})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Per-customer limit<input type="number" min="1" value={form.per_customer_limit} onChange={e=>setForm({...form,per_customer_limit:e.target.value})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Starts at<input type="datetime-local" value={form.starts_at} onChange={e=>setForm({...form,starts_at:e.target.value})} className="input mt-1"/></label>
      <label className="text-sm text-ink-soft">Expires at<input type="datetime-local" value={form.expires_at} onChange={e=>setForm({...form,expires_at:e.target.value})} className="input mt-1"/></label>
      <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>Active</label>
      {error&&<p className="text-sm text-danger sm:col-span-2 lg:col-span-3">{error}</p>}<div className="sm:col-span-2 lg:col-span-3"><button disabled={saving} className="btn-primary">{saving?'Creating…':'Create coupon'}</button></div>
    </form>
    <div className="mt-6 grid gap-4 md:grid-cols-2">{rows.map(r=><div key={r.id} className="card p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-lg font-extrabold tracking-wide">{r.code}</p><p className="mt-1 text-sm text-ink-soft">{r.discount_type==='percent'?`${r.discount_value}% off`:`${formatEGP(r.discount_value)} off`} · {r.redemption_count} uses</p></div><button onClick={()=>toggle(r)} className={`rounded-full px-3 py-1 text-xs font-semibold ${r.active?'bg-emerald/10 text-emerald-dark':'bg-paper-dim text-ink-soft'}`}>{r.active?'Active':'Inactive'}</button></div><p className="mt-3 text-xs text-ink-soft">Minimum {formatEGP(r.min_subtotal_egp)}{r.max_redemptions?` · max ${r.max_redemptions} uses`:''}{r.per_customer_limit?` · ${r.per_customer_limit}/customer`:''}</p></div>)}{rows.length===0&&<p className="text-sm text-ink-soft">No coupons yet.</p>}</div>
  </div>;
}
