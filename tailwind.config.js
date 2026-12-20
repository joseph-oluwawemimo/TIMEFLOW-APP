/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        timeflow: {
          midnight: '#060A14',
          obsidian: '#080D1A',
          navy: '#0B1220',
          'navy-card': '#111C31',
          'navy-surface': '#152238',
          'navy-border': '#1E2E4A',
          blue: '#2563EB',
          'blue-hover': '#1D4ED8',
          'blue-glow': '#3B82F6',
          gold: '#F5B034',
          'gold-amber': '#F5A623',
          'gold-hover': '#E5A831',
          white: '#F8FAFC',
          graphite: '#172033',
          amber: '#F59E0B',
          red: '#DC2626',
          green: '#22C55E'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Outfit', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
        condensed: ['Oswald', 'Bebas Neue', 'Inter Tight', 'Impact', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'Monaco', 'Courier New', 'monospace'],
        stage: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif']
      },
      keyframes: {
        pulseUrgent: {
          '0%, 100%': { opacity: 1, transform: 'scale(1)' },
          '50%': { opacity: 0.88, transform: 'scale(1.02)' },
        },
        flashRed: {
          '0%, 100%': { backgroundColor: 'rgba(220, 38, 38, 0.15)' },
          '50%': { backgroundColor: 'rgba(220, 38, 38, 0.4)' },
        },
        calmLightBlink: {
          '0%, 49%': { opacity: '1' },
          '50%, 100%': { opacity: '0.18' },
        }
      },
      animation: {
        'urgent': 'pulseUrgent 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'flash-critical': 'flashRed 1.2s infinite',
        'light-blink': 'calmLightBlink 1s ease-in-out infinite'
      }
    },
  },
  plugins: [],
}
