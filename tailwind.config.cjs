// დიზაინ-სისტემა: UI/UX Pro Max ("App Shell + Flat Design") ISync-ის შავ-თეთრ ბრენდზე მორგებული
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Hanken Grotesk"', '"Noto Sans Georgian"', 'system-ui', 'Segoe UI', 'sans-serif'] },
      colors: {
        ink: '#111111',      // foreground / brand
        sub: '#3F3F3F',      // secondary text
        mute: '#737373',     // muted text (4.7:1 on white)
        line: '#E8E8E8',     // borders
        soft: '#F4F4F4',     // hover / muted surface
        app: '#FFFFFF',      // app background
        brand: { DEFAULT: '#111111', dark: '#000000', light: '#EDEDED', bg: '#F6F6F6' },
        accent: '#EA580C',
        danger: '#DC2626',
      },
      boxShadow: { card: 'none', pop: '0 12px 32px rgba(0,0,0,.12)' },
      keyframes: {
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(4px)' }, '100%': { opacity: 1, transform: 'none' } },
        slideIn: { '0%': { transform: 'translateX(16px)', opacity: 0 }, '100%': { transform: 'none', opacity: 1 } },
      },
      animation: { fadeUp: 'fadeUp .18s ease-out both', slideIn: 'slideIn .2s ease-out both' },
    },
  },
}
