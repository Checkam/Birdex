// Config Tailwind pour le CSS précompilé (static/app.css).
// Build : voir scripts/build.sh
module.exports = {
  darkMode: 'class',
  content: {
    relative: true,
    files: ['../static/app.js', '../templates/*.html'],
  },
  theme: { extend: {} },
  plugins: [],
};
