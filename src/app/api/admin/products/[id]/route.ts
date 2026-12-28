import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { dbErrorResponse } from '@/lib/apiError';
import { isUuid } from '@/lib/uuid';
import { isOwnStorageUrl, storageObjectPath } from '@/lib/storageUrl';
import { productAdminSchema, productAdminUpdateSchema } from '@/lib/productAdminSchema';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-products-write:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const partial = productAdminUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!partial.success) return NextResponse.json({ error: 'Invalid product data.', issues: partial.error.flatten() }, { status: 400 });

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from('products')
    .select('*, variants:product_variants(*)')
    .eq('id', id)
    .maybeSingle();
  if (existingError) return dbErrorResponse('admin product read before update', existingError, 'Could not load the product.');
  if (!existing) return NextResponse.json({ error: 'Product not found.' }, { status: 404 });

  const merged = {
    name: partial.data.name ?? existing.name,
    slug: partial.data.slug ?? existing.slug,
    short_description: partial.data.short_description ?? existing.short_description,
    description: partial.data.description ?? existing.description,
    duration: partial.data.duration ?? existing.duration,
    price_egp: partial.data.price_egp ?? Number(existing.base_price_egp ?? existing.price_egp),
    image_url: partial.data.image_url !== undefined ? partial.data.image_url : existing.image_url,
    active: partial.data.active ?? existing.active,
    featured: partial.data.featured ?? existing.featured,
    category: partial.data.category ?? existing.category,
    fulfillment_time: partial.data.fulfillment_time ?? existing.fulfillment_time,
    what_you_receive: partial.data.what_you_receive ?? existing.what_you_receive,
    conditions: partial.data.conditions !== undefined ? partial.data.conditions : existing.conditions,
    name_ar: partial.data.name_ar !== undefined ? partial.data.name_ar : (existing.name_ar ?? null),
    short_description_ar: partial.data.short_description_ar !== undefined ? partial.data.short_description_ar : (existing.short_description_ar ?? null),
    description_ar: partial.data.description_ar !== undefined ? partial.data.description_ar : (existing.description_ar ?? null),
    duration_ar: partial.data.duration_ar !== undefined ? partial.data.duration_ar : (existing.duration_ar ?? null),
    fulfillment_time_ar: partial.data.fulfillment_time_ar !== undefined ? partial.data.fulfillment_time_ar : (existing.fulfillment_time_ar ?? null),
    what_you_receive_ar: partial.data.what_you_receive_ar !== undefined ? partial.data.what_you_receive_ar : (existing.what_you_receive_ar ?? null),
    conditions_ar: partial.data.conditions_ar !== undefined ? partial.data.conditions_ar : (existing.conditions_ar ?? null),
    max_quantity: partial.data.max_quantity ?? existing.max_quantity,
    account_fulfillment_type: partial.data.account_fulfillment_type ?? existing.account_fulfillment_type ?? 'both',
    display_position: partial.data.display_position ?? existing.display_position,
    variants: partial.data.variants ?? (existing.variants ?? []).map((variant: Record<string, unknown>) => ({
      id: variant.id,
      name: variant.name,
      short_description: variant.short_description ?? '',
      description: variant.description ?? '',
      duration: variant.duration,
      price_egp: Number(variant.price_egp),
      fulfillment_time: variant.fulfillment_time,
      what_you_receive: variant.what_you_receive ?? '',
      conditions: variant.conditions ?? null,
      name_ar: (variant.name_ar as string | null | undefined) ?? null,
      short_description_ar: (variant.short_description_ar as string | null | undefined) ?? null,
      description_ar: (variant.description_ar as string | null | undefined) ?? null,
      duration_ar: (variant.duration_ar as string | null | undefined) ?? null,
      fulfillment_time_ar: (variant.fulfillment_time_ar as string | null | undefined) ?? null,
      what_you_receive_ar: (variant.what_you_receive_ar as string | null | undefined) ?? null,
      conditions_ar: (variant.conditions_ar as string | null | undefined) ?? null,
      active: variant.active,
      display_position: variant.display_position,
    })),
  };
  const validated = productAdminSchema.safeParse(merged);
  if (!validated.success) return NextResponse.json({ error: 'Invalid product data.', issues: validated.error.flatten() }, { status: 400 });

  const previousImageUrl = existing.image_url as string | null;
  const { variants, ...productInput } = validated.data;
  const { data: product, error } = await supabase
    .rpc('admin_save_product', {
      p_actor: session.userId,
      p_product_id: id,
      p_product: productInput,
      p_variants: variants,
    })
    .single();
  if (error || !product) {
    return dbErrorResponse('admin product update transaction', error ?? new Error('No product returned'), 'Could not update the product.', {
      uniqueMessage: 'A product with this slug, or a duplicate option name, already exists.',
    });
  }

  if (previousImageUrl && previousImageUrl !== validated.data.image_url && isOwnStorageUrl(previousImageUrl, 'product-images')) {
    const oldPath = storageObjectPath(previousImageUrl, 'product-images');
    if (oldPath) {
      const { error: cleanupError } = await supabase.storage.from('product-images').remove([oldPath]);
      if (cleanupError) console.error('failed to clean up replaced product image', cleanupError.message);
    }
  }

  const { data, error: finalError } = await supabase
    .from('products')
    .select('*, variants:product_variants(*)')
    .eq('id', id)
    .single();
  if (finalError) return dbErrorResponse('admin product reload', finalError, 'Product saved, but could not reload it.');
  return NextResponse.json({ product: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-products-write:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { error } = await supabase.from('products').update({ active: false }).eq('id', id);
  if (error) return dbErrorResponse('admin product deactivate', error, 'Could not deactivate the product.');
  return NextResponse.json({ ok: true });
}
