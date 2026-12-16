// Moves a node to <body> so it renders in a top-level stacking context instead
// of being clipped or painted over by its ancestors (overflow, z-index).
export function portal(node) {
	document.body.appendChild(node);
	return {
		destroy() {
			node.parentNode?.removeChild(node);
		}
	};
}
