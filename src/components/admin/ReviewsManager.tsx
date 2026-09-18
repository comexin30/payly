'use client';

import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';

type Row = { id: string; customer_name: string; rating: number; title: string | null; comment: string; status: 'pending'|'approved'|'rejected'; created_at: string; product: { name: string } | null; order: { order_number: string } | null };

export function ReviewsManager() {
  const [rows, setRows] = useState<Row[]>([]); const [loading, setLoading] = useState(true);
  async function load() { setLoading(true); const r=await fetch('/api/admin/reviews'); const d=await r.json(); setRows(d.reviews ?? []); setLoading(false); }
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetch('/api/admin/reviews');
      const d = await r.json();
      if (!cancelled) { setRows(d.reviews ?? []); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);
  async function setStatus(id:string,status:Row['status']) { await fetch(`/api/admin/reviews/${id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})}); load(); }
  return <div><div><h1 className="text-2xl font-extrabold">Reviews</h1><p className="mt-1 text-sm text-ink-soft">Approve only genuine fulfilled-order reviews.</p></div>
    {loading ? <p className="mt-6 text-sm text-ink-soft">Loading…</p> : <div className="mt-6 space-y-4">{rows.map(r=><div key={r.id} className="card p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-bold">{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)} · {r.product?.name ?? 'Subscription'}</p><p className="mt-1 text-xs text-ink-soft">{r.customer_name} · {r.order?.order_number ?? '—'} · {formatDate(r.created_at)}</p></div><select value={r.status} onChange={e=>setStatus(r.id,e.target.value as Row['status'])} className="input w-auto py-2 text-xs"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>{r.title && <p className="mt-4 font-semibold">{r.title}</p>}<p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{r.comment}</p></div>)}{rows.length===0&&<p className="text-sm text-ink-soft">No reviews yet.</p>}</div>}</div>;
}
