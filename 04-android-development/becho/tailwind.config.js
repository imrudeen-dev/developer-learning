/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        becho: {
          background: '#0b1117',
          surface: '#121b23',
          elevated: '#18232d',
          accent: '#7fa99a',
          muted: '#9aa8a2',
        },
      },
    },
  },
  plugins: [],
};
