import { defineConfig } from 'vite';

// GitHub Pages hosts this project under a repository sub-path.
// Netlify and local preview host it at the domain root.
const base = process.env.GITHUB_ACTIONS === 'true' ? '/7-star-school-bus-app/' : '/';

export default defineConfig({ base });
