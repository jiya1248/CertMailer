/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    './web/**/*.{js,ts,jsx,tsx}',
    './integration/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          300: '#7cc5fb',
          400: '#38a5f8',
          500: '#0e87ea',
          600: '#026acb',
          700: '#0354a4',
          800: '#074886',
          900: '#0c3d6f',
          950: '#082649',
        },
      },
    },
  },
  plugins: [],
};
