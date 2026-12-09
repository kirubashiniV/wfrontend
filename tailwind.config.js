/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        pulse: {
          ink: "#15233d",
          blue: "#4b67f5",
          mint: "#29b99a"
        }
      }
    }
  },
  plugins: []
};
