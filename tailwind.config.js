/** @type {import('tailwindcss').Config} */
// gray-* lee variables CSS (index.css): en modo claro valen EXACTAMENTE lo mismo que el gris de
// Tailwind, y en modo oscuro (clase .dark, solo dentro del portal) se invierten. Asi las pantallas
// existentes funcionan en oscuro sin agregar dark: a cada clase (modo oscuro traido de nexora-hotel).
const gray = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((k) => [k, `rgb(var(--gray-${k}) / <alpha-value>)`]),
);

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        gray,
        // Tonos del modo oscuro de nexora-corporacion (fondo, tarjetas y menus).
        ink: { 950: '#06070d', 900: '#0b0d17', 850: '#10131f', 800: '#151927', 700: '#1e2333', 600: '#2a3044' },
        brand: {
          50: 'rgb(var(--brand-50) / <alpha-value>)',
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
          800: 'rgb(var(--brand-800) / <alpha-value>)',
          900: 'rgb(var(--brand-900) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
};
