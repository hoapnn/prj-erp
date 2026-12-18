/** @type {import('tailwindcss').Config} */
const shade = (n) => `rgb(var(--b-${n}) / <alpha-value>)`;
export default {
  // a separately built module only needs its own classes and the shared UI kit's
  content: process.env.MODULE ? [`./src/modules/${process.env.MODULE}/**/*.{js,jsx}`, './src/ui/**/*.{js,jsx}'] : ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: shade(50), 100: shade(100), 200: shade(200), 300: shade(300), 400: shade(400),
          500: shade(500), 600: shade(600), 700: shade(700), 800: shade(800), 900: shade(900),
        },
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', 2: 'rgb(var(--ink-2) / <alpha-value>)', 3: 'rgb(var(--ink-3) / <alpha-value>)', 4: 'rgb(var(--ink-4) / <alpha-value>)' },
        panel: 'rgb(var(--panel) / <alpha-value>)',
        soft: 'rgb(var(--soft) / <alpha-value>)',
      },
      borderRadius: { card: 'var(--radius)' },
      boxShadow: {
        chip: '0 1px 2px rgba(16,24,20,.06), 0 0 0 1px rgba(16,24,20,.05)',
        card: '0 1px 2px rgba(16,24,20,.04), 0 6px 18px -8px rgba(16,24,20,.10)',
        pop: '0 18px 50px -12px rgba(10,20,15,.28), 0 0 0 1px rgba(10,20,15,.06)',
      },
    },
  },
  plugins: [],
};
