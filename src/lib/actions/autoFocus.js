// Focuses the node when it appears, and again whenever `enabled` turns back on
// (e.g. after a loading state or an overlay that covered it goes away).
// Deferred one frame so a `disabled` attribute flipped by the same state change
// is already off in the DOM; focusing a disabled input is silently ignored.
export function autoFocus(node, enabled = true) {
	let frame;

	function apply(on) {
		cancelAnimationFrame(frame);
		if (!on) return;
		frame = requestAnimationFrame(() => {
			if (node.isConnected && !node.disabled) node.focus({ preventScroll: true });
		});
	}

	apply(enabled);

	return {
		update: apply,
		destroy() {
			cancelAnimationFrame(frame);
		}
	};
}
