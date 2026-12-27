'use client';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: '#F6F7F8', color: '#101923', margin: 0 }}>
        <main style={{ fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: 520, margin: '96px auto', padding: '32px 24px', textAlign: 'center', background: '#FFFFFF', border: '1px solid #DCE2EA', borderRadius: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: '0 0 8px' }}>Payly couldn&apos;t load</h1>
          <p style={{ fontSize: 14, color: '#4E5D6F', margin: '0 0 24px', lineHeight: 1.5 }}>
            Please try again. No payment is confirmed automatically.
          </p>
          <button
            onClick={reset}
            style={{ background: '#0A5C52', color: '#FFFFFF', border: 0, borderRadius: 8, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
