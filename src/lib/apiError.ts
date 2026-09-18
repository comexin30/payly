import { NextResponse } from 'next/server';

interface DbErrorLike {
  message: string;
  code?: string;
}

/**
 * Logs the real Postgres/Supabase error server-side (useful details:
 * message, code) and returns a generic, safe message to the client.
 * Never forward `error.message` directly in a response body — it can
 * include table/column names, constraint names, or other schema internals
 * (spec §44 — errors must not leak database internals).
 *
 * Pass `uniqueMessage` for a friendlier response on a unique-constraint
 * violation (Postgres code 23505), e.g. "This slug is already in use."
 */
export function dbErrorResponse(
  context: string,
  error: DbErrorLike | null,
  fallback = 'Something went wrong. Please try again.',
  opts?: { status?: number; uniqueMessage?: string }
) {
  console.error(`${context} failed`, error?.code ?? '', error?.message ?? '');

  if (error?.code === '23505' && opts?.uniqueMessage) {
    return NextResponse.json({ error: opts.uniqueMessage }, { status: 409 });
  }

  return NextResponse.json({ error: fallback }, { status: opts?.status ?? 400 });
}
