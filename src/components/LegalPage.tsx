function normalizeTitle(value: string) {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function LegalPage({ title, body }: { title: string; body: string }) {
  const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const pageTitle = normalizeTitle(title);
  return (
    <div className="container-page max-w-prose py-14">
      <h1 className="page-title">{title}</h1>
      <article className="mt-8 space-y-5 border-t border-line pt-7 text-sm leading-7 text-ink-soft">
        {blocks.map((block, index) => {
          const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
          if (index === 0 && lines.length === 1 && normalizeTitle(lines[0]).includes(pageTitle.split(' ')[0])) return null;
          const heading = lines[0];
          const isHeading = /^\d+\.\s+/.test(heading) || (/^[A-Z][^.!?]{2,80}$/.test(heading) && lines.length > 1);
          if (isHeading) {
            return (
              <section key={`${index}-${heading}`}>
                <h2 className="text-base font-semibold text-ink">{heading}</h2>
                {lines.slice(1).map((line, i) => (
                  <p key={i} className="mt-2 whitespace-pre-line">{line}</p>
                ))}
              </section>
            );
          }
          return <p key={index} className="whitespace-pre-line">{block}</p>;
        })}
      </article>
    </div>
  );
}
