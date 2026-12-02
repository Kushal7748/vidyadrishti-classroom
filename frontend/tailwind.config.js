/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ["Inter Tight", "sans-serif"],
        serif: ["Instrument Serif", "serif"],
      },
      colors: {
        whiteBg: "#FAF7F2",
        lightCard: "rgba(250, 247, 242, 0.8)",
        charcoalText: "#064E3B",
        emeraldHeading: "#022C22",
        emeraldText: "#064E3B",
        emeraldMuted: "#065F46",
        emeraldLight: "#047857",
        vermillion: "#E03622",
        vermillionDark: "#C52918",
        vermillionLight: "#FF4E3A",
        warmIvory: "#FAF7F2",
        warmIvoryCard: "#F4EFE6",
        lightBorder: "rgba(6, 78, 59, 0.14)",
      }
    },
  },
  plugins: [],
}
