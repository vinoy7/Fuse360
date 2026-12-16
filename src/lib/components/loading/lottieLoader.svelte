<script>
	import { onDestroy, onMount } from "svelte";
	// Don't import lottie directly, we'll import it dynamically in onMount

	let animation;
	let animationContainer;
	let lottie;
	let {
		lottieWidth = "24px",
		lottieHeight = "24px",
		src = null,
		loop = true,
		autoplay = true,
		text = null
	} = $props();

	// 5x5 "rag-retrieve" dot-matrix loader: outer ring sweeps by angle,
	// middle ring follows with a slight random offset, center dot settles last.
	const GRID_SIZE = 5;
	const CENTER = (GRID_SIZE - 1) / 2;
	const RAND_SEED = 0x9e3779b1;

	function pseudoRandom(seed) {
		let t = (seed + RAND_SEED) >>> 0;
		t = Math.imul(t ^ (t >>> 16), 2246822507);
		t = Math.imul(t ^ (t >>> 13), 3266489909);
		t ^= t >>> 16;
		return (t >>> 0) / 0xffffffff;
	}

	const dots = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
		const dx = (i % GRID_SIZE) - CENTER;
		const dy = Math.floor(i / GRID_SIZE) - CENTER;
		const dist = Math.max(Math.abs(dx), Math.abs(dy));
		const angle = (((Math.atan2(dy, dx) + Math.PI * 2.5) % (Math.PI * 2)) / (Math.PI * 2));
		const delay = dist === 2 ? angle * 1600 : dist === 1 ? 1700 + pseudoRandom(i) * 800 : 2600;
		return { i, delay };
	});

	const gridPixels = parseFloat(lottieWidth) || 56;
	const dotSize = gridPixels / 8;
	const dotGap = dotSize * 0.75;

	async function initializeLottie() {
		try {
			// Only proceed if we're in browser environment and container exists
			if (typeof window === "undefined" || !animationContainer) {
				console.warn("Cannot initialize Lottie: browser environment or container not available");
				return;
			}

			// Dynamically import lottie-web only in browser
			if (!lottie) {
				lottie = (await import("lottie-web")).default;
			}

			// Clean up existing animation
			if (animation) animation.destroy();

			const response = await fetch(src);
			if (!response.ok) {
				throw new Error(`Failed to load animation: ${response.statusText}`);
			}
			const animationData = await response.json();

			// Create new lottie animation with SVG renderer
			animation = lottie.loadAnimation({
				container: animationContainer,
				renderer: "svg",
				loop,
				autoplay,
				animationData,
				rendererSettings: {
					clearCanvas: false,
					progressiveLoad: true,
					hideOnTransparent: true
				}
			});
		} catch (error) {
			console.error("Error initializing Lottie:", error);
		}
	}

	// Lifecycle management - only run in browser, and only for custom Lottie sources
	onMount(() => {
		if (typeof window !== "undefined" && src) {
			initializeLottie();
		}
	});

	onDestroy(() => {
		if (typeof window !== "undefined" && animation) {
			animation.destroy();
		}
	});
</script>

<div class="flex flex-col items-center gap-3">
	{#if src}
		<div
			style="width: {lottieWidth};height:{lottieHeight}"
			bind:this={animationContainer}
			class="flex items-center"
		></div>
	{:else}
		<div
			class="flex items-center justify-center"
			style="width:{lottieWidth};height:{lottieHeight}"
			role="status"
			aria-label={text ?? "Loading"}
		>
			<div class="rag-retrieve-grid" style="--dot-size:{dotSize}px;--dot-gap:{dotGap}px">
				{#each dots as dot (dot.i)}
					<span class="dot" style="--d:{dot.delay}"></span>
				{/each}
			</div>
		</div>
	{/if}
	{#if text}
		<p class="text-sm text-[#8C8D8F]">{text}</p>
	{/if}
</div>

<style>
	.rag-retrieve-grid {
		display: grid;
		grid-template-columns: repeat(5, var(--dot-size));
		gap: var(--dot-gap);
	}

	.dot {
		width: var(--dot-size);
		height: var(--dot-size);
		border-radius: 50%;
		background: var(--Interactive-Default, #623cea);
		opacity: 0.12;
		animation: rag-retrieve 3s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
		animation-delay: calc(var(--d, 0) * 1ms);
	}

	@keyframes rag-retrieve {
		0%,
		100% {
			opacity: 0.12;
			transform: scale(1);
		}
		6% {
			opacity: 1;
			transform: scale(1.2);
		}
		16% {
			opacity: 0.12;
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
			opacity: 0.85;
		}
	}
</style>
