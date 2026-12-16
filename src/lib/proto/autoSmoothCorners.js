// PROTO: squircle corners (Figma-style corner smoothing) on every element
// whose corner radius is 2px or more, using Lisse (@lisse/svelte).
//
// The components are copies of the real Fuse360 ones, so rather than adding
// `use:smoothCorners` to each of them, this one helper watches the page and
// applies the same action to whatever is rounded.
//
// ponytail: whole-page rescan on DOM change (debounced). Fine for a prototype;
// in the real app, put `use:smoothCorners` on the shared components instead.
import { smoothCorners } from '@lisse/svelte';

const SMOOTHING = 0.6; // Figma's "iOS" preset
const MIN_RADIUS = 2;
const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];

/** element -> { action, key } */
const live = new Map();
let rescanTimer;

function cornerRadii(el, style) {
	const limit = Math.min(el.offsetWidth, el.offsetHeight) / 2;
	return CORNERS.map((corner) => {
		const raw = style[`border${corner}Radius`].split(' ')[0];
		const px = raw.endsWith('%') ? (parseFloat(raw) / 100) * limit * 2 : parseFloat(raw);
		return Math.min(px || 0, limit);
	});
}

// Lisse rounds an element with clip-path, which also cuts off anything that
// sticks out of it (an open dropdown, a popup, a tooltip). Elements with such
// content keep their plain rounded corners.
function hasOverflowingContent(el, style) {
	if (style.overflowX !== 'visible' && style.overflowY !== 'visible') return false;
	return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
}

const sticksOut = (inner, outer) =>
	inner.left < outer.left - 1 || inner.top < outer.top - 1 || inner.right > outer.right + 1 || inner.bottom > outer.bottom + 1;

/** Ancestors that a popup (absolute/fixed element) reaches outside of. */
function ancestorsWithPopups(entries) {
	const blocked = new Set();
	for (const [el, style] of entries) {
		const fixed = style.position === 'fixed';
		if (!fixed && style.position !== 'absolute') continue;
		const rect = el.getBoundingClientRect();
		if (!rect.width || !rect.height) continue;

		let escapes = false;
		for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
			if (sticksOut(rect, node.getBoundingClientRect())) {
				// A scroll container already cuts its absolute content off at its edge.
				if (!fixed && getComputedStyle(node).overflowX !== 'visible') break;
				blocked.add(node);
				escapes = true;
				// Lisse isolates the parent of every element it rounds, which traps the
				// popup's z-index below whatever follows that parent. Lift the parent.
				// ponytail: z-index stays after the popup closes; reset it if that ever shows.
				if (node.style.isolation === 'isolate' && node.style.zIndex !== '1') node.style.zIndex = '1';
			}
		}
		// clip-path lifts later siblings above a popup that has no z-index of its own.
		if (escapes && style.zIndex === 'auto') el.style.zIndex = '1';
	}
	return blocked;
}

function release(el) {
	const tracked = live.get(el);
	tracked?.action?.destroy?.();
	if (tracked?.shadowHidden) el.style.boxShadow = '';
	live.delete(el);
}

// Tailwind's `ring-0` leaves a box-shadow with no size at all. Lisse would still
// draw it as a filled shape, which some browsers show as a black block.
function hasEmptyShadow(style) {
	if (style.boxShadow === 'none') return false;
	return style.boxShadow
		.split(/,(?![^(]*\))/)
		.every((layer) => /rgba\([^)]*,\s*0\)|transparent/.test(layer) || (layer.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).every((n) => parseFloat(n) === 0));
}

function apply(el, style, blocked) {
	const tracked = live.get(el);
	if (blocked || !el.offsetWidth || !el.offsetHeight) return tracked && release(el);

	const radii = cornerRadii(el, style);
	if (Math.max(...radii) < MIN_RADIUS || hasOverflowingContent(el, style)) return tracked && release(el);

	const key = radii.map((r) => r.toFixed(1)).join('/');
	if (tracked?.key === key) return;
	if (tracked) release(el);

	const shadowHidden = hasEmptyShadow(style);
	if (shadowHidden) el.style.boxShadow = 'none';

	const corner = (radius) => ({ radius, smoothing: SMOOTHING, preserveSmoothing: false });
	const action = smoothCorners(el, {
		corners: {
			topLeft: corner(radii[0]),
			topRight: corner(radii[1]),
			bottomRight: corner(radii[2]),
			bottomLeft: corner(radii[3])
		}
	});
	live.set(el, { action, key, shadowHidden });
}

function scan(root) {
	for (const el of live.keys()) if (!el.isConnected) release(el);
	// SVG internals and Lisse's own overlays (also SVG) are left alone.
	const entries = [...root.querySelectorAll('*')]
		.filter((el) => !(el instanceof SVGElement))
		.map((el) => [el, getComputedStyle(el)]);
	const blocked = ancestorsWithPopups(entries);
	// An element that is mid-animation (the sliding tab highlight) is left alone:
	// Lisse's overlay does not follow it and shows up as a black block. It gets
	// its smooth corners on the rescan after the animation ends.
	let animating = false;
	for (const [el, style] of entries) {
		// Colour fades on hover are CSS transitions and don't move anything.
		const moving = el.getAnimations().some((a) => !(a instanceof CSSTransition));
		animating ||= moving;
		apply(el, style, blocked.has(el) || moving);
	}
	clearTimeout(rescanTimer);
	if (animating) rescanTimer = setTimeout(() => scan(root), 250);
}

/** Re-reads an element's border/shadow after a state change (focus, error). */
function refresh(el) {
	for (let node = el, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
		if (live.has(node)) {
			release(node);
			apply(node, getComputedStyle(node), false);
		}
	}
}

/** Svelte action for the app root. */
export function autoSmoothCorners(root) {
	let frame;
	const schedule = () => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => scan(root));
	};
	const observer = new MutationObserver((mutations) => {
		// A component that rewrites its own inline style (a hover colour) wipes the
		// clip-path Lisse put there; start that element over.
		for (const { type, attributeName, target } of mutations) {
			const wiped = target.dataset?.state === 'ready' && !target.style.clipPath;
			if (type !== 'attributes' || attributeName !== 'style' || !live.has(target) || !wiped) continue;
			// Lisse's cleanup puts back the style it saved earlier, so keep the new one.
			const fresh = target.getAttribute('style');
			release(target);
			target.setAttribute('style', fresh);
			// Otherwise Lisse reads the border colour halfway through its hover fade.
			target.style.transition = 'none';
		}
		schedule();
	});
	observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });

	// Twice: straight away, and again once the 200ms colour fade has finished, so
	// the border is not captured half-way between its focused and default colour.
	const onFocusChange = (e) => {
		requestAnimationFrame(() => refresh(e.target));
		setTimeout(() => refresh(e.target), 260);
	};
	root.addEventListener('focusin', onFocusChange);
	root.addEventListener('focusout', onFocusChange);
	window.addEventListener('resize', schedule);
	schedule();

	return {
		destroy() {
			observer.disconnect();
			cancelAnimationFrame(frame);
			root.removeEventListener('focusin', onFocusChange);
			root.removeEventListener('focusout', onFocusChange);
			window.removeEventListener('resize', schedule);
			for (const el of [...live.keys()]) release(el);
		}
	};
}
