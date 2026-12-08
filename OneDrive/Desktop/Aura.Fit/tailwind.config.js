/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#101410',
        surface: '#1B211B',
        'surface-elevated': '#232B23',
        'surface-subtle': '#151A15',
        primary: '#B9F34A',
        'primary-hover': '#C8F76B',
        'primary-muted': 'rgba(185, 243, 74, 0.14)',
        text: '#F5F7F2',
        muted: '#8B9588',
        border: 'rgba(245, 247, 242, 0.09)',
        'border-strong': 'rgba(245, 247, 242, 0.18)',
        success: '#35C98A',
        warning: '#FFBD59',
        error: '#FF6868',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
        panel: '16px',
        control: '12px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.35), 0 8px 24px rgba(0, 0, 0, 0.25)',
        focus: '0 0 0 2px #101410, 0 0 0 4px #B9F34A',
      },
    },
  },
  plugins: [],
};
