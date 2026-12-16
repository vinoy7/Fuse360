<script>
	import { onMount } from "svelte";

	let { closeForm } = $props();
	let isUsingKeyboard = $state(false);

	// Add global event listener to track keyboard/mouse usage
	onMount(() => {
		const handleGlobalMouseDown = () => {
			isUsingKeyboard = false;
		};

		const handleGlobalKeyDown = (e) => {
			if (e.key === "Tab") {
				isUsingKeyboard = true;
			}
		};

		window.addEventListener("mousedown", handleGlobalMouseDown);
		window.addEventListener("keydown", handleGlobalKeyDown);

		return () => {
			window.removeEventListener("mousedown", handleGlobalMouseDown);
			window.removeEventListener("keydown", handleGlobalKeyDown);
		};
	});
</script>

<button
	onclick={closeForm}
	class="group flex items-center justify-center rounded-md outline-none hover:bg-[#F3F0FF] {isUsingKeyboard
		? 'focus:shadow-[0px_0px_0px_2px_rgba(122,40,255,0.2)]'
		: 'focus:ring-0'}"
	aria-label="Close"
>
	<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
		<path
			d="M8 20L14 14M14 14L20 8M14 14L8 8M14 14L20 20"
			stroke="#939596"
			class="group-hover:stroke-[#623CEA]"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	</svg>
</button>
