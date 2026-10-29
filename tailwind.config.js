/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        base: "#F5F3EF",
        card: {
          DEFAULT: "#FFFFFF",
          hover: "#FAF8F5",
        },
        primary: "#1A1A1A",
        secondary: "#6B7280",
        tertiary: "#9CA3AF",
        border: "#E5E2DC",
        accent: {
          DEFAULT: "#E8654A",
          hover: "#D4553B",
          light: "#FDEEE9",
        },
        status: {
          listening: "#3B82F6",
          muted: "#EF4444",
          processing: "#F59E0B",
          idle: "#10B981",
          disconnected: "#6B7280",
        },
        semantic: {
          success: "#10B981",
          warning: "#F59E0B",
          error: "#EF4444",
          info: "#3B82F6",
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      borderRadius: {
        'sm': '8px',
        'md': '12px',
        'lg': '16px',
        'xl': '24px',
      },
      boxShadow: {
        'warm-sm': '0 1px 2px rgba(0,0,0,0.04)',
        'warm-md': '0 4px 12px rgba(0,0,0,0.06)',
        'warm-lg': '0 8px 24px rgba(0,0,0,0.08)',
      }
    },
  },
  plugins: [],
}
