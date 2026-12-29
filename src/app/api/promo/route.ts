import { NextResponse } from 'next/server';
import { getActivePublicPromo } from '@/lib/coupons';

export const dynamic = 'force-dynamic';

export async function GET() {
  const promo = await getActivePublicPromo();
  return NextResponse.json(
    { promo },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  );
}
