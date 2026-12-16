import { Tween, prefersReducedMotion } from 'svelte/motion';
import { cubicOut } from 'svelte/easing';

export const COUNT_UP_DURATION = 1000;

/**
 * A number that counts up from 0 to `getTarget()` when the component mounts,
 * and glides to the new value whenever the target changes. Read `.current`.
 * Jumps straight to the value for users who ask for reduced motion.
 *
 * Call during component initialisation (it sets up an effect).
 *
 * @param {() => number} getTarget
 * @param {{ duration?: number }} [options]
 */
export function countUp(getTarget, { duration = COUNT_UP_DURATION } = {}) {
	const tween = new Tween(0, {
		duration: () => (prefersReducedMotion.current ? 0 : duration),
		easing: cubicOut
	});

	$effect(() => {
		tween.target = Number(getTarget()) || 0;
	});

	return tween;
}
