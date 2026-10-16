import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef6ff",
          100: "#d9eaff",
          200: "#bcdbff",
          300: "#8ec4ff",
          400: "#59a2ff",
          500: "#2f7dff",
          600: "#185cf5",
          700: "#1347e1",
          800: "#163bb6",
          900: "#17368f",
        },
      },
    },
  },
  plugins: [],
};

export default config;
