import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "oklch(0.985 0.003 60)",
          2: "oklch(0.965 0.004 60)",
          3: "oklch(0.945 0.005 60)",
        },
        ink: {
          DEFAULT: "oklch(0.20 0.012 60)",
          soft: "oklch(0.42 0.010 60)",
          mute: "oklch(0.62 0.008 60)",
          faint: "oklch(0.78 0.006 60)",
        },
        rule: {
          DEFAULT: "oklch(0.90 0.005 60)",
          strong: "oklch(0.82 0.006 60)",
        },
        accent: {
          DEFAULT: "oklch(0.50 0.16 45)",
          deep: "oklch(0.42 0.17 42)",
          tint: "oklch(0.96 0.02 45)",
        },
        ok: "oklch(0.52 0.10 145)",
        warn: "oklch(0.62 0.13 75)",
        bad: "oklch(0.50 0.18 30)",
      },
      fontFamily: {
        sans: [
          "Inter",
          "Noto Sans SC",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "system-ui",
          "sans-serif",
        ],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
        // P4 W2: wordmark / 大字号 hero 用 Space Grotesk(几何感 sans,品牌触点)
        display: ['"Space Grotesk"', "Inter", "system-ui", "sans-serif"],
      },
      fontSize: {
        // Fixed rem scale, ratio 1.125
        xs: ["0.75rem", { lineHeight: "1.4" }],     // 12px
        sm: ["0.875rem", { lineHeight: "1.55" }],   // 14px — primary body
        base: ["1rem", { lineHeight: "1.55" }],     // 16px
        md: ["1.125rem", { lineHeight: "1.45" }],   // 18px
        lg: ["1.25rem", { lineHeight: "1.4" }],     // 20px — h3
        xl: ["1.5rem", { lineHeight: "1.3" }],      // 24px — h1/h2
        "2xl": ["2rem", { lineHeight: "1.2" }],     // 32px
        "3xl": ["3rem", { lineHeight: "1.05" }],    // 48px — score
      },
      letterSpacing: {
        tight: "-0.01em",
        snug: "-0.005em",
        wide: "0.05em",
        wider: "0.12em",
      },
      transitionTimingFunction: {
        "out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
        "out-expo": "cubic-bezier(0.19, 1, 0.22, 1)",
      },
      animation: {
        "bar-fill": "barFill 0.4s cubic-bezier(0.25, 1, 0.5, 1) both",
        // P4 W2: 登录失败时表单 shake (匹配 GitHub xingxingbk-git/login 项目风格)
        shake: "shake 0.4s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
      },
      keyframes: {
        barFill: {
          "0%": { transform: "scaleX(0)" },
          "100%": { transform: "scaleX(1)" },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "10%, 30%, 50%, 70%, 90%": { transform: "translateX(-4px)" },
          "20%, 40%, 60%, 80%": { transform: "translateX(4px)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
