import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./engine/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        cormorant: ["'Cormorant Garamond'", "Georgia", "serif"],
        playfair: ["'Playfair Display'", "Georgia", "serif"],
        dmserif: ["'DM Serif Display'", "Georgia", "serif"],
        baskerville: ["'Libre Baskerville'", "Georgia", "serif"],
        manrope: ["'Manrope'", "system-ui", "sans-serif"],
        inter: ["'Inter'", "system-ui", "sans-serif"],
        space: ["'Space Grotesk'", "system-ui", "sans-serif"],
        notoserif: ["'Noto Serif'", "Georgia", "serif"],
      },
      colors: {
        stilldays: {
          fg: "var(--sd-fg)",
          muted: "var(--sd-muted)",
          accent: "var(--sd-accent)",
          dominant: "var(--sd-dominant)",
          secondary: "var(--sd-secondary)",
          surface: "var(--sd-surface)",
        },
      },
      transitionTimingFunction: {
        atmospheric: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
