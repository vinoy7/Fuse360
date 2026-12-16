<script>
	import { onMount } from "svelte";
	let {
		title = "Create Account",
		textSize = "text-xl",
		backButton = false,
		closeButton = true,
		handleBack,
		closeForm,
		ifClaim=false
	} = $props();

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
<div class="w-full border-b border-[#EDEDED]">
<div class="flex flex-row justify-between h-[60px] px-[19px] py-4 {ifClaim?'max-w-[1440px] mx-auto':''}">
	<div class="flex flex-row gap-2">
		{#if backButton}
			<button
				aria-label="Back"
				onclick={handleBack}
				class="group rounded-md cursor-pointer outline-none hover:bg-[#F3F0FF] {isUsingKeyboard
					? 'focus:shadow-[0px_0px_0px_2px_rgba(122,40,255,0.2)]'
					: 'focus:ring-0'}"
			>
				<svg
					width="28"
					height="28"
					viewBox="0 0 28 28"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
				>
					<path
						d="M11.5592 7C9.19288 8.81482 7.06756 10.9349 5.23571 13.3066C5.07857 13.5101 5 13.755 5 14M11.5592 21C9.19288 19.1852 7.06756 17.0651 5.23571 14.6934C5.07857 14.4899 5 14.245 5 14M5 14H23"
						stroke="#939596"
						class="group-hover:stroke-[#623CEA]"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</button>
		{/if}
		<div class="{textSize} flex items-center text-[#262626]">{title}</div>
	</div>

	{#if closeButton}
		<button
			onclick={closeForm}
			class="group cursor-pointer rounded-md relative outline-none hover:bg-[#F3F0FF] {isUsingKeyboard
				? 'focus:shadow-[0px_0px_0px_2px_rgba(122,40,255,0.2)]'
				: 'focus:ring-0'}"
			aria-label="Close"
		>
			<svg
				width="28"
				height="28"
				viewBox="0 0 28 28"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M8 20L14 14M14 14L20 8M14 14L8 8M14 14L20 20"
					stroke="#262626"
					class="group-hover:stroke-[#623CEA]"
					stroke-width="1.75"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</button>

	{/if}
</div>
</div>