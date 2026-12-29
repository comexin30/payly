'use client';

export function OpenChatButton({
  view = 'chat',
  className,
  children,
}: {
  view?: 'menu' | 'chat' | 'request';
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('payly:open-chat', { detail: { view } }))}
      className={className}
    >
      {children}
    </button>
  );
}
