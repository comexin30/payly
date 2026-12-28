import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatEGP } from '@/lib/format';
import { cairoDayBoundaryUtc } from '@/lib/timezone';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Analytics', robots: { index: false, follow: false } };
const PAID = new Set(['payment_confirmed', 'processing', 'fulfilled', 'completed']);
const CHUNK = 1000;
type SearchParams = { from?: string; to?: string };
type OrderRow = { id:string; total_egp:number; discount_egp:number|null; status:string; payment_method:string|null; created_at:string; product:{name?:string}|null };
type EventRow = { id:number; event_type:string; session_id:string|null; order_id:string|null; product_id:string|null; created_at:string };

function validDate(v?: string){ return Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v)); }
function bounds(from?:string,to?:string){ return { start: validDate(from) ? cairoDayBoundaryUtc(from!,false) : undefined, end: validDate(to) ? cairoDayBoundaryUtc(to!,true) : undefined }; }

async function fetchOrders(from?:string,to?:string):Promise<OrderRow[]> {
  const supabase=createAdminClient(); const {start,end}=bounds(from,to); const all:OrderRow[]=[];
  for(let offset=0;;offset+=CHUNK){
    let q=supabase.from('orders').select('id,total_egp,discount_egp,status,payment_method,created_at,product:products(name)');
    if(start) q=q.gte('created_at',start); if(end) q=q.lte('created_at',end);
    const {data,error}=await q.order('created_at',{ascending:false}).range(offset,offset+CHUNK-1);
    if(error){console.error('analytics orders',error.message);break;} const rows=(data??[]) as unknown as OrderRow[]; all.push(...rows); if(rows.length<CHUNK) break;
  }
  return all;
}
async function fetchEvents(from?:string,to?:string):Promise<EventRow[]> {
  const supabase=createAdminClient(); const {start,end}=bounds(from,to); const all:EventRow[]=[];
  for(let offset=0;;offset+=CHUNK){
    let q=supabase.from('analytics_events').select('id,event_type,session_id,order_id,product_id,created_at');
    if(start) q=q.gte('created_at',start); if(end) q=q.lte('created_at',end);
    const {data,error}=await q.order('created_at',{ascending:false}).range(offset,offset+CHUNK-1);
    if(error){console.error('analytics events',error.message);break;} const rows=(data??[]) as EventRow[]; all.push(...rows); if(rows.length<CHUNK) break;
  }
  return all;
}
function uniqueEventCount(events:EventRow[], type:string){
  const rows=events.filter(e=>e.event_type===type); const keys=new Set<string>();
  for(const e of rows){
    if(['order_created','payment_submitted','payment_verified','order_fulfilled'].includes(type) && e.order_id) keys.add(`o:${e.order_id}`);
    else if(e.session_id) keys.add(`s:${e.session_id}`);
    else keys.add(`e:${e.id}`);
  }
  return keys.size;
}

async function getAnalytics(from?: string,to?: string){
  const supabase=createAdminClient(); const {start,end}=bounds(from,to);
  let customerQ=supabase.from('customers').select('id',{count:'exact',head:true}); if(start) customerQ=customerQ.gte('created_at',start); if(end) customerQ=customerQ.lte('created_at',end);
  let referralQ=supabase.from('referrals').select('id',{count:'exact',head:true}).eq('status','qualified'); if(start) referralQ=referralQ.gte('qualified_at',start); if(end) referralQ=referralQ.lte('qualified_at',end);
  const [orders,events,customersRes,supportRes,referralRes]=await Promise.all([
    fetchOrders(from,to), fetchEvents(from,to), customerQ,
    supabase.from('support_tickets').select('id',{count:'exact',head:true}).in('status',['open','in_progress']), referralQ,
  ]);
  const kept=orders.filter(o=>PAID.has(o.status)); const refunded=orders.filter(o=>o.status==='refunded');
  const net=kept.reduce((s,o)=>s+Number(o.total_egp),0); const refundedValue=refunded.reduce((s,o)=>s+Number(o.total_egp),0);
  const avg=kept.length?net/kept.length:0; const discounts=kept.reduce((s,o)=>s+Number(o.discount_egp??0),0);
  const pageViews=uniqueEventCount(events,'page_view'), productViews=uniqueEventCount(events,'product_view'), checkout=uniqueEventCount(events,'checkout_started');
  const orderEvents=uniqueEventCount(events,'order_created'), paymentEvents=uniqueEventCount(events,'payment_submitted'), verifiedEvents=uniqueEventCount(events,'payment_verified'), fulfilledEvents=uniqueEventCount(events,'order_fulfilled');
  const conversion=checkout?orderEvents/checkout*100:0, payRate=orderEvents?paymentEvents/orderEvents*100:0, verifyRate=paymentEvents?verifiedEvents/paymentEvents*100:0;
  const byProduct=new Map<string,{orders:number,revenue:number}>(), byMethod=new Map<string,{orders:number,revenue:number}>();
  for(const o of kept){ const name=o.product?.name??'Unknown'; const a=byProduct.get(name)??{orders:0,revenue:0}; a.orders++;a.revenue+=Number(o.total_egp);byProduct.set(name,a); const m=o.payment_method??'unknown';const b=byMethod.get(m)??{orders:0,revenue:0};b.orders++;b.revenue+=Number(o.total_egp);byMethod.set(m,b); }
  return {orders:orders.length,net,refundedValue,avg,discounts,pending:orders.filter(o=>o.status==='payment_verification').length,completed:orders.filter(o=>o.status==='completed').length,pageViews,productViews,checkout,orderEvents,paymentEvents,verifiedEvents,fulfilledEvents,conversion,payRate,verifyRate,newCustomers:customersRes.count??0,openSupport:supportRes.count??0,qualifiedReferrals:referralRes.count??0,byProduct:[...byProduct.entries()].sort((a,b)=>b[1].revenue-a[1].revenue),byMethod:[...byMethod.entries()]};
}

export default async function AnalyticsPage({searchParams}:{searchParams:Promise<SearchParams>}){const p=await searchParams;const a=await getAnalytics(p.from,p.to);const maxProd=Math.max(1,...a.byProduct.map(([,v])=>v.revenue));return <div>
  <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-extrabold">Analytics</h1><p className="mt-1 text-sm text-ink-soft">Deduplicated first-party funnel plus verified, non-refunded revenue.</p></div><form className="flex flex-wrap items-end gap-2"><label className="text-xs text-ink-soft">From<input name="from" type="date" defaultValue={p.from} className="input mt-1 py-2 text-xs"/></label><label className="text-xs text-ink-soft">To<input name="to" type="date" defaultValue={p.to} className="input mt-1 py-2 text-xs"/></label><button className="btn-primary py-2 text-xs">Apply</button><Link href="/admin/dashboard/analytics" className="btn-secondary py-2 text-xs">Clear</Link></form></div>
  <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Net revenue" value={formatEGP(a.net)}/><Stat label="Orders" value={String(a.orders)}/><Stat label="Average paid order" value={formatEGP(a.avg)}/><Stat label="Discounts on kept orders" value={formatEGP(a.discounts)}/><Stat label="Refunded" value={formatEGP(a.refundedValue)}/><Stat label="Pending verification" value={String(a.pending)}/><Stat label="Completed" value={String(a.completed)}/><Stat label="New customers" value={String(a.newCustomers)}/></div>
  <div className="card mt-6 p-5"><div><p className="font-bold">Conversion funnel</p><p className="mt-1 text-xs text-ink-soft">Browser stages are deduplicated by session; order/payment stages by order ID, reducing refresh double-counting.</p></div><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">{[['Page views',a.pageViews],['Product views',a.productViews],['Checkout starts',a.checkout],['Orders',a.orderEvents],['Payment submitted',a.paymentEvents],['Payment verified',a.verifiedEvents],['Fulfilled',a.fulfilledEvents]].map(([l,v])=><div key={String(l)} className="rounded-lg bg-paper-dim p-3"><p className="text-[10px] text-ink-soft">{l}</p><p className="mt-1 text-lg font-extrabold">{v}</p></div>)}</div><div className="mt-4 grid gap-3 sm:grid-cols-3"><Rate label="Checkout → order" value={a.conversion}/><Rate label="Order → payment submitted" value={a.payRate}/><Rate label="Submitted → verified" value={a.verifyRate}/></div></div>
  <div className="mt-6 grid gap-5 xl:grid-cols-2"><div className="card p-5"><p className="font-semibold text-ink">Revenue by subscription</p><div className="mt-4 space-y-4">{a.byProduct.map(([name,v])=><div key={name}><div className="flex justify-between gap-3 text-xs"><span>{name} · <span className="tabular">{v.orders} orders</span></span><strong className="tabular">{formatEGP(v.revenue)}</strong></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-recessed"><div className="h-full rounded-full bg-accent" style={{width:`${Math.max(3,v.revenue/maxProd*100)}%`}}/></div></div>)}{a.byProduct.length===0&&<p className="text-xs text-ink-soft">No confirmed revenue in this range.</p>}</div></div><div className="card p-5"><p className="font-semibold text-ink">Operations</p><div className="mt-4 grid grid-cols-2 gap-3"><Stat label="Open support" value={String(a.openSupport)}/><Stat label="Qualified referrals" value={String(a.qualifiedReferrals)}/>{a.byMethod.map(([m,v])=><Stat key={m} label={`${m} revenue`} value={formatEGP(v.revenue)}/>)}</div></div></div>
</div>}
function Stat({label,value}:{label:string;value:string}){return <div className="rounded-lg border border-line bg-surface p-4"><p className="text-xs font-medium text-ink-muted">{label}</p><p className="mt-2 text-lg font-bold text-ink tabular">{value}</p></div>}
function Rate({label,value}:{label:string;value:number}){return <div className="rounded-lg border border-line bg-recessed/40 p-3"><p className="text-xs text-ink-soft">{label}</p><p className="mt-1 font-bold text-ink tabular">{value.toFixed(1)}%</p></div>}
