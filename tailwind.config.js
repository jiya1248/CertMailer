/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './web/index.html',
    './web/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f6ff',
          100: '#e0edff',
          200: '#bae0ff',
          300: '#7cc8ff',
          400: '#36adff',
          500: '#0c8eff',
          600: '#006ee6',
          700: '#0057b8',
          800: '#004996',
          900: '#063d7a',
          950: '#042752',
        },
      },
    },
  },
  plugins: [],
};
