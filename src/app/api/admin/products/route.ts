import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { dbErrorResponse } from '@/lib/apiError';
import { productAdminSchema } from '@/lib/productAdminSchema';

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-products-read:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('products')
    .select('*, variants:product_variants(*)')
    .order('created_at', { ascending: false });
  if (error) return dbErrorResponse('admin products list', error, 'Could not load products.', { status: 500 });

  const products = (data ?? []).map((product) => ({
    ...product,
    variants: Array.isArray(product.variants)
      ? [...product.variants].sort((a, b) => a.display_position - b.display_position || a.created_at.localeCompare(b.created_at))
      : [],
  }));
  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-products-write:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = productAdminSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid product data.', issues: parsed.error.flatten() }, { status: 400 });
  }

  const { variants, ...productInput } = parsed.data;
  const supabase = createAdminClient();
  const { data: product, error } = await supabase
    .rpc('admin_save_product', {
      p_actor: session.userId,
      p_product_id: null,
      p_product: productInput,
      p_variants: variants,
    })
    .single();

  if (error || !product) {
    return dbErrorResponse('admin product create transaction', error ?? new Error('No product returned'), 'Could not create the product.', {
      uniqueMessage: 'A product with this slug, or a duplicate option name, already exists.',
    });
  }

  const productId = typeof product === 'object' && product !== null && 'id' in product && typeof product.id === 'string'
    ? product.id
    : null;
  if (!productId) {
    return dbErrorResponse('admin product create transaction result', new Error('Product transaction did not return a valid id.'), 'Product was created, but its identifier could not be verified.');
  }

  const { data: complete, error: reloadError } = await supabase
    .from('products')
    .select('*, variants:product_variants(*)')
    .eq('id', productId)
    .single();
  if (reloadError) return dbErrorResponse('admin product create reload', reloadError, 'Product was created, but could not be reloaded.');

  return NextResponse.json({ product: complete });
}
