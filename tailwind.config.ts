import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: 'rgb(var(--bg-obsidian) / <alpha-value>)',
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        paper: 'rgb(var(--bg-canvas) / <alpha-value>)',
        surface: 'rgb(var(--bg-surface) / <alpha-value>)',
        recessed: 'rgb(var(--bg-recessed) / <alpha-value>)',
        'paper-dim': 'rgb(var(--bg-recessed) / <alpha-value>)',
        elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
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
        'on-accent': 'rgb(var(--on-accent) / <alpha-value>)',
        emerald: {
          DEFAULT: 'rgb(var(--status-green) / <alpha-value>)',
          dark: 'rgb(var(--accent) / <alpha-value>)',
          light: 'rgb(var(--status-green-bg) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--amber) / <alpha-value>)',
          light: 'rgb(var(--amber-bg) / <alpha-value>)',
        },
        'status-blue': {
          DEFAULT: 'rgb(var(--status-blue) / <alpha-value>)',
          bg: 'rgb(var(--status-blue-bg) / <alpha-value>)',
        },
        'status-green': {
          DEFAULT: 'rgb(var(--status-green) / <alpha-value>)',
          bg: 'rgb(var(--status-green-bg) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--danger) / <alpha-value>)',
          bg: 'rgb(var(--danger-bg) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        arabic: ['var(--font-arabic)', 'system-ui', 'sans-serif'],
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
        card: '0 1px 0 rgba(255, 255, 255, 0.04) inset, 0 10px 30px rgba(0, 0, 0, 0.42)',
        soft: '0 1px 0 rgba(255, 255, 255, 0.05) inset, 0 18px 46px rgba(0, 0, 0, 0.56)',
        vault: '0 1px 0 rgba(240, 214, 154, 0.14) inset, 0 24px 56px rgba(0, 0, 0, 0.68)',
      },
      maxWidth: { prose: '68ch' },
    },
  },
  plugins: [],
};

export default config;
