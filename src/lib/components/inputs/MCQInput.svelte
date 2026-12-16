<script>
	import CheckBox from "../buttons/checkBox.svelte";


	let {
		title = 'Card Title',
		options = [],
		selected = [],
		onChange,
		collapsedCount = 5
	} = $props();

	let expanded = $state(false);

	let visibleOptions = $derived(
		expanded ? options : options.slice(0, collapsedCount)
	);
	let hasMore = $derived(options.length > collapsedCount);

	// Option values are usually primitives (id strings), but can be objects
	// (e.g. { id, name } for vendor filters) — compare/key by `.id` when so.
	function identity(value) {
		return value && typeof value === 'object' ? value.id : value;
	}

	function isSelected(value) {
		const id = identity(value);
		return selected.some((v) => identity(v) === id);
	}

	function toggle(value) {
		const id = identity(value);
		const next = isSelected(value)
			? selected.filter((v) => identity(v) !== id)
			: [...selected, value];
		onChange?.(next);
	}
</script>

<div class="flex w-full flex-col gap-3 rounded-xl border border-(--Grey-50) bg-white p-4">
	<h1 class="text-base font-semibold   text-(--Font-Primary)">{title}</h1>
	<div class="flex w-full flex-col items-start gap-2">
		{#each visibleOptions as option (identity(option.value))}
			<label class="flex w-full cursor-pointer items-center gap-2.5">
				<CheckBox isChecked={isSelected(option.value)} handleClick={() => toggle(option.value)} />
				{#if option.badge}
					<span
						class="flex h-7 items-center justify-center truncate rounded px-2 py-1 text-sm font-medium leading-5 tracking-[-0.28px] {option.badge.bg} {option.badge.text}"
					>
						{option.label}
					</span>
				{:else}
					<span class="truncate text-base text-(--Font-Primary)">{option.label}</span>
				{/if}
			</label>
		{/each}

		{#if hasMore}
			<button
				type="button"
				class="text-sm font-medium text-(--Interactive-Default) hover:text-(--Interactive-Hover-Dark)"
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? 'Show less' : 'Show more'}
			</button>
		{/if}
	</div>
</div>
