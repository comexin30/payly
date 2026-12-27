export function PaylyWordmark({
  variant = 'gold',
  className = 'h-7 w-auto',
  label = 'Payly',
}: {
  variant?: 'gold' | 'light' | 'dark';
  className?: string;
  label?: string;
}) {
  const colorClass =
    variant === 'light'
      ? 'text-[#F3EFE6]'
      : variant === 'dark'
      ? 'text-[#0B0C0E]'
      : 'text-accent';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 94 35"
      fill="none"
      role="img"
      aria-label={label}
      className={`${colorClass} ${className}`}
    >
      <path
        fill="currentColor"
        d="M2 4 H13.8 C18.9 4 22.2 6.8 22.2 11.2 C22.2 15.6 18.9 18.4 13.8 18.4 H8.2 V15.1 H13.5 C16.6 15.1 18.5 13.6 18.5 11.2 C18.5 8.8 16.6 7.3 13.5 7.3 H5.6 V26 H2 Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M37.4 11.2 H40.8 V26 H37.4 V23.6 C36.1 25.3 34.1 26.3 31.6 26.3 C27.2 26.3 24.2 23.0 24.2 18.6 C24.2 14.2 27.2 10.9 31.6 10.9 C34.1 10.9 36.1 11.9 37.4 13.6 V11.2 Z M32.4 23.1 C35.1 23.1 37.3 21.2 37.3 18.6 C37.3 16.0 35.1 14.1 32.4 14.1 C29.7 14.1 27.7 16.0 27.7 18.6 C27.7 21.2 29.7 23.1 32.4 23.1 Z"
      />
      <path
        fill="currentColor"
        d="M44.2 11.2 H47.9 L52.9 21.5 L57.8 11.2 H61.5 L50.7 32.4 H47.0 L50.8 25.0 Z"
      />
      <path
        fill="currentColor"
        d="M65.4 4.8 L69.0 3.6 V26 H65.4 Z"
      />
      <path
        fill="currentColor"
        d="M72.8 11.2 H76.5 L81.5 21.5 L86.4 11.2 H90.1 L79.3 32.4 H75.6 L79.4 25.0 Z"
      />
    </svg>
  );
}
