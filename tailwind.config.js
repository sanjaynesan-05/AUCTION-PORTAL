/** @type {import('tailwindcss').Config} */
// "Floodlit" design tokens. See implementation_plans/ui_redesign_plan.md §3.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#07080B', // page
          900: '#0D0F14', // solid surface
          800: '#151821', // raised surface, inputs
          700: '#1E222D', // hover
        },
        line: 'rgba(255,255,255,0.08)',
        hi: '#F4F5F7',
        mid: '#A3A8B4',
        lo: '#6B7180',
        gold: { DEFAULT: '#E8B341', soft: '#F2CD78', deep: '#B9862A' },
        live: '#FF3B30',
        unsold: '#8A8F9C',
        // The current bidder's colour, set at runtime on a parent as --team (an "r g b" triple)
        team: 'rgb(var(--team, 232 179 65) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        display: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.08em' }],
        'mega': ['10rem', { lineHeight: '0.85' }],
      },
      // Tight radii: broadcast graphics are sharp, not blobby
      borderRadius: {
        ctl: '8px', // buttons, inputs, pills
        card: '14px', // panels
      },
      boxShadow: {
        glass: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 24px 48px -24px rgba(0,0,0,0.6)',
        lift: '0 12px 32px -16px rgba(0,0,0,0.7)',
      },
      transitionTimingFunction: {
        snap: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      transitionDuration: {
        snap: '180ms',
        swing: '420ms',
      },
    },
  },
  plugins: [],
};
