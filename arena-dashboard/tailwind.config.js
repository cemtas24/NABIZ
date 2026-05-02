/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          void: '#030303',
          panel: '#0a0a0c',
          rail: '#121214',
          line: 'rgba(255,255,255,0.08)',
          silver: '#a8a8ae',
          frost: '#e6e6ea',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        serif: ['"EB Garamond"', 'serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        editorial: ['"EB Garamond"', 'serif'],
        bodyserif: ['Georgia', 'Charter', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
};
