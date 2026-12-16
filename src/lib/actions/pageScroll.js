// Usage:
//   <div use:pageScroll class="overflow-y-auto"> ... </div>
//   <div use:pageScroll={{ modal: true }} class="overflow-y-auto"> ... </div>
//
// Pass { modal: true } for lists inside a modal/drawer

const containers = [];
let listenerAttached = false;

function isTypingTarget(el) {
	if (!el) return false;
	const tag = el.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function isVisible(el) {
	const rect = el.getBoundingClientRect();
	const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
	const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
	return width > 0 && height > 0;
}

function pickTarget() {
	let fallback = null;
	for (let i = containers.length - 1; i >= 0; i--) {
		const entry = containers[i];
		if (!entry.node.isConnected || !isVisible(entry.node)) continue;
		if (entry.modal) return entry.node;
		if (!fallback) fallback = entry.node;
	}
	return fallback;
}

function ensureGlobalListener() {
	if (listenerAttached || typeof window === 'undefined') return;
	listenerAttached = true;

	window.addEventListener('keydown', (e) => {
		if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
		if (isTypingTarget(document.activeElement)) return;

		const target = pickTarget();
		if (!target) return;

		e.preventDefault();
		const amount = target.clientHeight * 0.9;
		target.scrollBy({ top: e.key === 'PageDown' ? amount : -amount, behavior: 'smooth' });
	});
}

export function pageScroll(node, params = {}) {
	ensureGlobalListener();
	const entry = { node, modal: !!params?.modal };
	containers.push(entry);

	return {
		destroy() {
			const index = containers.indexOf(entry);
			if (index !== -1) containers.splice(index, 1);
		}
	};
}
