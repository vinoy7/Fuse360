import adapter from '@sveltejs/adapter-static';

export default {
	kit: {
		// 404.html lets GitHub Pages hand unknown URLs to the app.
		adapter: adapter({ fallback: '404.html' }),
		// GitHub Pages serves the site from /<repo-name>; empty when run locally.
		paths: { base: process.env.BASE_PATH ?? '' }
	}
};
