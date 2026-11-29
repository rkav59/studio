
import type { Config } from "tailwindcss";

export default {
    darkMode: ["class"],
    content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: { // Ensure extend is used for custom theme values
      // Text scales independently from rem-based spacing and touch targets.
      fontSize: {
        xs: ['0.4875rem', { lineHeight: '1rem' }],
        sm: ['0.56875rem', { lineHeight: '1.25rem' }],
        base: ['0.65rem', { lineHeight: '1.5rem' }],
        lg: ['0.73125rem', { lineHeight: '1.75rem' }],
        xl: ['0.8125rem', { lineHeight: '1.75rem' }],
        '2xl': ['0.975rem', { lineHeight: '2rem' }],
        '3xl': ['1.21875rem', { lineHeight: '2.25rem' }],
        '4xl': ['1.4625rem', { lineHeight: '2.5rem' }],
        '5xl': ['1.95rem', { lineHeight: '1' }],
        '6xl': ['2.4375rem', { lineHeight: '1' }],
        '7xl': ['2.925rem', { lineHeight: '1' }],
        '8xl': ['3.9rem', { lineHeight: '1' }],
        '9xl': ['5.2rem', { lineHeight: '1' }],
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))'
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))'
        },
        success: { DEFAULT: 'hsl(var(--success))', foreground: 'hsl(var(--success-foreground))', background: 'hsl(var(--success-background))' },
        warning: { DEFAULT: 'hsl(var(--warning))', foreground: 'hsl(var(--warning-foreground))', background: 'hsl(var(--warning-background))' },
        critical: { DEFAULT: 'hsl(var(--critical))', foreground: 'hsl(var(--critical-foreground))', background: 'hsl(var(--critical-background))' },
        info: { DEFAULT: 'hsl(var(--info))', foreground: 'hsl(var(--info-foreground))', background: 'hsl(var(--info-background))' },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
          'positive-green': 'hsl(var(--chart-positive-green))'
        },
        sidebar: {
          DEFAULT: 'hsl(var(--sidebar-background))',
          foreground: 'hsl(var(--sidebar-foreground))',
          primary: 'hsl(var(--sidebar-primary))',
          'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
          accent: 'hsl(var(--sidebar-accent))',
          'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
          border: 'hsl(var(--sidebar-border))',
          ring: 'hsl(var(--sidebar-ring))'
        }
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      fontFamily: {
        sans: ['var(--font-app)'],
        body: ['var(--font-app)'],
        headline: ['var(--font-app)'],
      },
      boxShadow: { card: "0 1px 2px 0 rgb(15 23 42 / 0.05)" },
      keyframes: {
        'accordion-down': {
          from: {
            height: '0'
          },
          to: {
            height: 'var(--radix-accordion-content-height)'
          }
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)'
          },
          to: {
            height: '0'
          }
        },
        blob: {
          "0%": {
            transform: "translate(0px, 0px) scale(1)",
          },
          "33%": {
            transform: "translate(30px, -50px) scale(1.1)",
          },
          "66%": {
            transform: "translate(-20px, 20px) scale(0.9)",
          },
          "100%": {
            transform: "translate(0px, 0px) scale(1)",
          },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        blob: 'blob 7s infinite',
      }
    }
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;

