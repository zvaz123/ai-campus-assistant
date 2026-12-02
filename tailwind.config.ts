import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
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
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      keyframes: {
        "pulse-dot": {
          "0%, 80%, 100%": { opacity: "0.25", transform: "scale(0.8)" },
          "40%": { opacity: "1", transform: "scale(1)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        aurora: {
          "0%, 100%": { transform: "translate(0, 0) scale(1)" },
          "33%": { transform: "translate(6%, -4%) scale(1.08)" },
          "66%": { transform: "translate(-5%, 5%) scale(0.95)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "gradient-x": {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "0.9", transform: "scale(1.08)" },
        },
        drift: {
          "0%, 100%": { transform: "translateY(0) rotate(0deg)" },
          "50%": { transform: "translateY(-14px) rotate(3deg)" },
        },
        sparkle: {
          "0%, 100%": { opacity: "0", transform: "scale(0.4)" },
          "50%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        "pulse-dot": "pulse-dot 1.2s infinite ease-in-out",
        float: "float 6s ease-in-out infinite",
        aurora: "aurora 18s ease-in-out infinite",
        "aurora-slow": "aurora 26s ease-in-out infinite reverse",
        shimmer: "shimmer 2.4s linear infinite",
        "gradient-x": "gradient-x 6s ease infinite",
        "glow-pulse": "glow-pulse 4s ease-in-out infinite",
        drift: "drift 10s ease-in-out infinite",
        sparkle: "sparkle 3.6s ease-in-out infinite",
        "spin-slower": "spin 90s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
