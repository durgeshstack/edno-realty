import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: {
        '2xl': '1360px',
      },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        outline: 'hsl(var(--outline))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        surface: {
          DEFAULT: 'hsl(var(--background))',
          low: 'hsl(var(--surface-low))',
          container: 'hsl(var(--card))',
          high: 'hsl(var(--surface-high))',
        },
        'active-tint': {
          DEFAULT: 'hsl(var(--active-tint))',
          foreground: 'hsl(var(--active-tint-foreground))',
        },
        brand: {
          DEFAULT: 'hsl(var(--brand-accent))',
          foreground: 'hsl(var(--brand-accent-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          container: 'hsl(var(--error-container))',
          'container-foreground': 'hsl(var(--error-container-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
        },
        'indigo-badge': {
          DEFAULT: 'hsl(var(--indigo-container))',
          foreground: 'hsl(var(--indigo-container-foreground))',
        },
        'emerald-badge': {
          DEFAULT: 'hsl(var(--emerald-container))',
          foreground: 'hsl(var(--emerald-container-foreground))',
        },
        'slate-badge': {
          DEFAULT: 'hsl(var(--slate-container))',
          foreground: 'hsl(var(--slate-container-foreground))',
        },
        portal: {
          surface: 'hsl(var(--portal-surface))',
          'surface-low': 'hsl(var(--portal-surface-low))',
        },
        gold: {
          DEFAULT: 'hsl(var(--gold))',
          bronze: 'hsl(var(--gold-bronze))',
          tint: 'hsl(var(--gold-tint))',
          'tint-foreground': 'hsl(var(--gold-tint-foreground))',
        },
        emerald: {
          verified: 'hsl(var(--emerald-verified))',
          tint: 'hsl(var(--emerald-tint))',
          'tint-foreground': 'hsl(var(--emerald-tint-foreground))',
        },
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '12px',
        lg: '16px',
        full: '9999px',
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgb(0 0 0 / 0.04)',
        md: '0 2px 8px -2px rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.04)',
        lg: '0 8px 20px -4px rgb(0 0 0 / 0.08), 0 2px 6px -2px rgb(0 0 0 / 0.04)',
        card: '0 1px 2px 0 rgb(0 0 0 / 0.03)',
        'card-inner': 'none',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'Spline Sans Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      transitionTimingFunction: {
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
