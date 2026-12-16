<script>
	import SearchIcon from '$lib/components/icons/common/searchIcon.svelte';
	import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';

	let {
		value = $bindable(''),
		label = 'Search by Vendor Name',
		compactLabel = 'Search',
		width = '400px',
		compactWidth = '250px',
		ref = $bindable(null),
		isDisabled = false,
		onfocus = () => {}
	} = $props();

	let isHovered = $state(false);
	let isFocused = $state(false);
	let isCompact = $state(false);

	$effect(() => {
		if (!compactLabel && !compactWidth) return;
		const mql = window.matchMedia('(max-width: 1349px)');
		const update = () => (isCompact = mql.matches);
		update();
		mql.addEventListener('change', update);
		return () => mql.removeEventListener('change', update);
	});

	let effectiveLabel = $derived(isCompact && compactLabel ? compactLabel : label);
	let effectiveWidth = $derived(isCompact && compactWidth ? compactWidth : width);

	function clearSearch() {
		value = '';
	}

	function handleFocus(e) {
		isFocused = true;
		onfocus?.(e);
	}

	function handleBlur() {
		isFocused = false;
	}
</script>

<div class="relative flex flex-col items-start" style="width: {effectiveWidth}">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="flex items-center gap-2 self-stretch rounded-lg border px-3 py-2 transition-all duration-200 {isDisabled
			? 'cursor-not-allowed border-[#D4D4D6] bg-[#FAFAFA]'
			: isFocused
				? 'border-[#623CEA] bg-white shadow-[0px_0px_0px_2px_#623CEA33]'
				: isHovered
					? 'border-[#A4A4A6] bg-white'
					: 'border-[#D4D4D6] bg-white'}"
		onmouseenter={() => (isHovered = true)}
		onmouseleave={() => (isHovered = false)}
	>
		<div class="flex flex-1 items-center gap-2">
			<SearchIcon {isDisabled} size={20} class="h-5 w-5 shrink-0" />

			<input
				type="text"
				bind:this={ref}
				bind:value
				placeholder={effectiveLabel}
				autocomplete="off"
				disabled={isDisabled}
				onfocus={handleFocus}
				onblur={handleBlur}
				class="flex-1 border-none bg-transparent p-0 text-[#262626] focus:ring-0 focus:outline-none"
			/>

			{#if value && value.length > 0}
				<button
					type="button"
					onclick={clearSearch}
					class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#939596] transition-colors hover:text-[#623CEA]"
					aria-label="Clear search"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="12"
						height="12"
						viewBox="0 0 12 12"
						fill="none"
					>
						<path
							d="M0.75 10.75L5.75 5.75M5.75 5.75L10.75 0.75M5.75 5.75L0.75 0.75M5.75 5.75L10.75 10.75"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</button>
			{/if}
		</div>
	</div>

	{#if isDisabled && isHovered}
		<div class="absolute top-full left-0 z-50 mt-1.5 whitespace-nowrap">
			<TooltipComponent
				textContent="Search is unavailable while filters are <br> applied. Clear the filters to search."
				htmlContent={true}
			/>
		</div>
	{/if}
</div>

<style>
  input::placeholder {
    color: #8C8D8F
  }

  input:not(.is-disabled)::placeholder {
    color: #C1C1C3;
  }
</style>
