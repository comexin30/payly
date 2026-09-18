import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F5F4FA',
        'paper-dim': '#EFEDF7',
        ink: '#181628',
        'ink-soft': '#6C6788',
        purple: {
          DEFAULT: '#5B2BE0',
          dark: '#37148E',
          light: '#7C4DFF',
          pale: '#EEE9FF',
        },
        emerald: { DEFAULT: '#12B76A', dark: '#067647', light: '#D1FADF' },
        gold: { DEFAULT: '#E4B14B', light: '#FFF3CD' },
        line: '#E6E3F1',
        danger: '#D92D20',
      },
      fontFamily: {
        display: ['var(--font-display)', 'serif'],
        sans: ['var(--font-sans)', 'sans-serif'],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px',
        md: '12px',
        lg: '16px',
        xl: '22px',
      },
      boxShadow: {
        card: '0 14px 36px rgba(28, 19, 73, 0.07)',
        soft: '0 18px 48px rgba(33, 22, 87, 0.11)',
      },
      maxWidth: { prose: '68ch' },
      backgroundImage: {
        'brand-mesh': 'radial-gradient(circle at top left, rgba(124,77,255,.18), transparent 26%), radial-gradient(circle at top right, rgba(83,201,255,.16), transparent 30%), radial-gradient(circle at bottom center, rgba(255,147,211,.14), transparent 28%)',
      },
    },
  },
  plugins: [],
};

export default config;
