/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./*.{ts,tsx,js,jsx,vue}",
    "./styleTest/index.html",
  ],
  theme: {
    extend: {},
  },
  corePlugins: {
    preflight: true, // garder le reset
  },
  plugins: [
    function ({ addBase }) {
      addBase({
        ul: { listStyleType: 'disc', paddingLeft: '1.5rem' },
        ol: { listStyleType: 'decimal', paddingLeft: '1.5rem' },
      })
    }
  ]
  // Autres options si besoin
}
