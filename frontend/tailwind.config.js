/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Instrument Serif', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        arctic: {
          bg: '#F8FAFC',
          surface: '#FFFFFF',
          primary: '#2563EB',
          secondary: '#0D9488',
          heading: '#12304A',
          border: '#E2E8F0',
          muted: '#64748B',
          emergency: '#DC2626',
        },
        // Remap legacy navy tokens cleanly to Arctic light surfaces so every screen stays cohesive
        navy: {
          950: '#F8FAFC',
          900: '#FFFFFF',
          850: '#F1F5F9',
          800: '#F1F5F9',
          700: '#E2E8F0',
        },
        electric: {
          500: '#2563EB',
          400: '#1D4ED8',
          300: '#3B82F6',
        },
      },
      boxShadow: {
        'rim-sm': '0 1px 3px rgba(18, 48, 74, 0.06), 0 6px 20px rgba(18, 48, 74, 0.04)',
        'rim-glow': '0 4px 16px rgba(37, 99, 235, 0.16), 0 1px 3px rgba(18, 48, 74, 0.08)',
      },
    },
  },
  plugins: [],
};
