/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        studio: {
          bg: '#09090f',
          panel: '#11111a',
          card: '#161623',
          elevated: '#1d1d2e',
          border: 'rgba(255, 255, 255, 0.08)',
        },
      },
      boxShadow: {
        neon: '0 0 24px rgba(139, 92, 246, 0.35)',
        'neon-blue': '0 0 24px rgba(59, 130, 246, 0.35)',
        'neon-cyan': '0 0 20px rgba(6, 182, 212, 0.35)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
