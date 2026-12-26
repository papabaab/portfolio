/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: '#1699E5',
        sky: { DEFAULT: 'rgb(var(--accent) / <alpha-value>)' }, // see index.css
        night: 'rgb(var(--paper) / <alpha-value>)', // behind the text: navy, or white by day
        mist: 'rgb(var(--soft) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        dots: ['"Doto Variable"', '"Chakra Petch"', 'monospace'], // dot-matrix display: large sizes only
      },
    },
  },
  plugins: [],
};
