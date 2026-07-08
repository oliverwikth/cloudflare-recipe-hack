/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cf: {
          orange: '#FF4801',
          'orange-hover': '#FF7038',
          'orange-light': 'rgba(255,72,1,.08)',
          'orange-border': 'rgba(255,72,1,.2)',
          text: '#521000',
          'text-muted': 'rgba(82,16,0,.55)',
          'text-faint': 'rgba(82,16,0,.38)',
          'bg-100': '#FFFBF5',
          'bg-200': '#FFFDFB',
          'bg-300': '#FEF7ED',
          border: '#EBD5C1',
          'code-bg': '#0D0D0D',
          'code-text': '#E4E4E7',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['Fira Code', 'monospace'],
      }
    },
  },
  plugins: [],
}