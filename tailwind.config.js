/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 메인 브랜드 컬러 (CTA·어드민 액센트)
        brand: {
          DEFAULT: '#22C3BC',
          dark: '#1AA39D',
        },
      },
      fontFamily: {
        pixel: ['"DungGeunMo"', '"Galmuri11"', 'monospace'],
      },
      maxWidth: {
        stage: '480px', // 모바일 세로 고정 폭 (데스크톱 중앙 정렬)
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(16px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        baitPulse: {
          '0%, 100%': { opacity: '1', textShadow: '0 0 0 rgba(255,180,80,0)' },
          '50%': { opacity: '0.85', textShadow: '0 0 12px rgba(255,180,80,0.9)' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 400ms ease-out',
        slideUp: 'slideUp 300ms ease-out',
        baitPulse: 'baitPulse 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
