export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "JetBrains Mono", "ui-monospace", "SFMono-Regular", "Consolas", "monospace"]
      },
      colors: {
        paper: "#F5F3EE",
        canvas: "#F5F3EE",
        card: "#FFFFFF",
        primary: "#C1752E",
        accent: "#C1752E",
        ink: "#171A21",
        muted: "#6B6858",
        faint: "#8A8778",
        line: "#E3DFD4",
        success: "#3F7D58",
        warning: "#C1752E",
        danger: "#B54B3A"
      },
      boxShadow: {
        soft: "none",
        lift: "none"
      }
    },
  },
  plugins: [],
}

