import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        paper: 'rgb(var(--bg-canvas) / <alpha-value>)',
        surface: 'rgb(var(--bg-surface) / <alpha-value>)',
        recessed: 'rgb(var(--bg-recessed) / <alpha-value>)',
        'paper-dim': 'rgb(var(--bg-recessed) / <alpha-value>)',
        ink: 'rgb(var(--ink-primary) / <alpha-value>)',
        'ink-soft': 'rgb(var(--ink-secondary) / <alpha-value>)',
        'ink-muted': 'rgb(var(--ink-muted) / <alpha-value>)',
        line: 'rgb(var(--border-hairline) / <alpha-value>)',
        'line-strong': 'rgb(var(--border-strong) / <alpha-value>)',
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          bright: 'rgb(var(--accent-bright) / <alpha-value>)',
          pale: 'rgb(var(--accent-pale) / <alpha-value>)',
          ink: 'rgb(var(--accent-ink) / <alpha-value>)',
        },
        emerald: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          dark: 'rgb(var(--accent-hover) / <alpha-value>)',
          light: 'rgb(var(--accent-pale) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--amber) / <alpha-value>)',
          light: 'rgb(var(--amber-bg) / <alpha-value>)',
        },
        'status-blue': {
          DEFAULT: 'rgb(var(--status-blue) / <alpha-value>)',
          bg: 'rgb(var(--status-blue-bg) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--danger) / <alpha-value>)',
          bg: 'rgb(var(--danger-bg) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px',
        md: '12px',
        lg: '14px',
        xl: '18px',
        '2xl': '22px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 25, 35, 0.04), 0 8px 24px rgba(16, 25, 35, 0.05)',
        soft: '0 1px 2px rgba(16, 25, 35, 0.04), 0 16px 40px rgba(16, 25, 35, 0.08)',
        vault: '0 20px 50px rgba(16, 25, 35, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      },
      maxWidth: { prose: '68ch' },
    },
  },
  plugins: [],
};

export default config;
