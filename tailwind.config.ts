import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    // Одна шкала на весь интерфейс: 13 · 15 · 16 · 18 · 22 · 28 · 40
    fontSize: {
      xs: ["13px", "18px"],
      sm: ["15px", "22px"],
      base: ["16px", "24px"],
      lg: ["18px", "26px"],
      xl: ["22px", "28px"],
      "2xl": ["22px", "28px"],
      "3xl": ["28px", "34px"],
      "4xl": ["40px", "44px"],
      "5xl": ["40px", "44px"],
      // заголовок и цифра на входе и в шапке чата
      hero: ["clamp(38px, min(4.6vw, 7.4vh), 68px)", "1.04"],
      numeral: ["clamp(88px, min(11vw, 17vh), 168px)", "0.86"],
      // только экран проектора: код и вопрос живого опроса
      "6xl": ["60px", "1"],
      "7xl": ["72px", "1"],
      "8xl": ["96px", "1"],
    },
    extend: {
      colors: {
        // Фирменный синий из кристалла логотипа (#4570E0). Подменяет indigo во всём интерфейсе.
        indigo: {
          50: "#eef3fe",
          100: "#dfe8fd",
          200: "#c3d4fc",
          300: "#abc6fe",
          400: "#6c97f2",
          500: "#5482ec",
          600: "#4570e0",
          700: "#2c57c0",
          800: "#24479c",
          900: "#1f3c7d",
          950: "#141f45",
        },
        // Бирюзовый акцент — центральная грань кристалла
        mint: {
          100: "#dcf5ef",
          200: "#b8ebdf",
          300: "#88dccb",
          400: "#5fc7b6",
          500: "#52b7a9",
          600: "#3a9488",
        },
        navy: "#0f1730",
      },
      fontFamily: {
        sans: [
          "var(--font-golos)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        display: ["var(--font-geologica)", "var(--font-golos)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      keyframes: {
        "pulse-dot": {
          "0%, 80%, 100%": { opacity: "0.25", transform: "scale(0.8)" },
          "40%": { opacity: "1", transform: "scale(1)" },
        },
        // ответ «проявляется» косым срезом, как грань, поймавшая свет
        reveal: {
          "0%": { clipPath: "polygon(0 0, 0 0, -30% 100%, -30% 100%)" },
          "100%": { clipPath: "polygon(0 0, 135% 0, 105% 100%, 0 100%)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "pulse-dot": "pulse-dot 1.2s infinite ease-in-out",
        reveal: "reveal 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) backwards",
        shimmer: "shimmer 2.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
