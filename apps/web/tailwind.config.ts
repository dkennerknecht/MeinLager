import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#f4f2ee",
        ink: "#1e2125",
        accent: "#c6662b",
        accentDark: "#8f4615",
        border: "#d7d0c7"
      },
      boxShadow: {
        panel: "0 12px 30px rgba(30,33,37,0.08)"
      }
    }
  },
  plugins: []
};

export default config;
