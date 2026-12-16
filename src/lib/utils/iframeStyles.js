

const MIN_WAIT_MS = 300;
const MAX_WAIT_MS = 5000;

function absolutizeUrls(cssText, baseHref) {
	if (!baseHref) return cssText;
	return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, url) => {
		if (/^(data:|blob:|https?:|\/\/|#)/i.test(url)) return match;
		try {
			return `url(${quote}${new URL(url, baseHref).href}${quote})`;
		} catch {
			return match;
		}
	});
}

/**
 * Copy the page's CSS into the iframe document.
 *
 * @param {Document} iframeDoc
 */
export function copyPageStyles(iframeDoc) {
	for (const sheet of Array.from(document.styleSheets)) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch {
			rules = null; // cross-origin: the browser won't hand over its rules
		}

		if (rules) {
			const style = iframeDoc.createElement('style');
			if (sheet.media?.mediaText) style.media = sheet.media.mediaText;
			style.textContent = absolutizeUrls(
				Array.from(rules, (rule) => rule.cssText).join('\n'),
				sheet.href
			);
			iframeDoc.head.appendChild(style);
		} else if (sheet.ownerNode) {
			iframeDoc.head.appendChild(sheet.ownerNode.cloneNode(true));
		}
	}
}

function linkLoaded(link) {
	// Already applied (served from cache before we got here).
	if (link.sheet) return Promise.resolve();
	return new Promise((resolve) => {
		link.addEventListener('load', () => resolve(), { once: true });
		// A stylesheet that fails to load shouldn't block the document forever.
		link.addEventListener('error', () => resolve(), { once: true });
	});
}

/**
 * Resolves once any stylesheet still linked in the iframe and its fonts have
 * loaded, and never sooner than 300ms (layout needs a moment to settle).
 * Capped at 5s so a stalled request can't hang printing.
 *
 * @param {Document} iframeDoc
 */
export async function stylesheetsReady(iframeDoc) {
	const links = Array.from(iframeDoc.querySelectorAll('link[rel="stylesheet"]'));
	const loaded = Promise.all(links.map(linkLoaded)).then(() => iframeDoc.fonts?.ready);
	const cap = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));
	await Promise.all([
		Promise.race([loaded, cap]),
		new Promise((resolve) => setTimeout(resolve, MIN_WAIT_MS))
	]);
}
