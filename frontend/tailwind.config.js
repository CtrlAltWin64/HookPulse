/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["Cormorant Garamond", "Georgia", "serif"],
        mono: ["DM Mono", "ui-monospace", "monospace"],
      },
      colors: {
        canvas: "#000000",
        raised: "#0B0C0E",
        surface: "#101114",
        ink: "#FCFDFF",
        muted: "#A1A4A5",
        slate: "#52595B",
        resend: {
          blue: "#00A3FF",
          midblue: "#3B9EFF",
          green: "#11FF99",
          yellow: "#FFC53D",
          orange: "#FF801F",
          red: "#FF2047",
        },
      },
    },
  },
  plugins: [],
};
