'use client';

import { useState } from 'react';

export function FulfillmentActions({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  let safeUrl: string | null = null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') safeUrl = parsed.toString();
  } catch {
    // Not a URL — likely an activation code/account identifier.
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={copy} className="btn-secondary px-3 py-2 text-xs">{copied ? 'Copied' : 'Copy details'}</button>
      {safeUrl && <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3 py-2 text-xs">Open link ↗</a>}
    </div>
  );
}
