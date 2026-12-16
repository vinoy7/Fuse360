import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { readdirSync } from 'node:fs';

const base = process.env.BASE_PATH ?? '';

// PROTO: the copied components reference static files from the site root
// ('/vendorLogo1.svg'). On GitHub Pages the site lives under /<repo-name>, so
// at build time those references get the base path put in front.
// ponytail: text rewrite keyed on the names in static/; no-op when base is ''.
function staticBasePath() {
	const names = readdirSync('static').map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	const pattern = new RegExp(`(['"\`])/(${names.join('|')})(?=['"\`/])`, 'g');
	return {
		name: 'static-base-path',
		enforce: 'pre',
		transform(code, id) {
			if (!base || !id.includes('/src/') || !/\.(svelte|js)$/.test(id.split('?')[0])) return;
			return code.replace(pattern, `$1${base}/$2`);
		}
	};
}

export default defineConfig({
	plugins: [staticBasePath(), tailwindcss(), sveltekit()]
});
