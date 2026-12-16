<script>
	// Wraps RadioButton into a keyboard-navigable grid: arrow keys move a
	// roving highlight between options, Enter confirms the highlighted option
	// (same as clicking it) and hands off to onchange, which the caller uses
	// to focusFieldById into whatever comes next for that value — mirrors
	// recordPaymentForm.svelte's per-value nextFieldByMethod routing, since a
	// single static nextFieldId can't express "next field depends on which
	// option was picked". The group can be entered programmatically via
	// focusFieldById(id) like any other field in the Enter-key chain.
	import RadioButton from './radioButton.svelte';
	import { focusFieldById } from '$lib/utils/keyboardNav';

	let {
		id = null,
		name,
		heading = '',
		subheading = '',
		required = false,
		options = [],
		value = $bindable(),
		columns = 2,
		gap = '0.75rem',
		disabled = false,
		hasError = false,
		onchange,
		...rest
	} = $props();

	let focusedIndex = $state(Math.max(0, options.findIndex((o) => o.value === value)));

	// The group's own id resolves to the first option, so callers can enter
	// this component the same way they enter any other field: focusFieldById(id).
	function optionId(index) {
		if (index === 0 && id) return id;
		return `${id ?? name}-option-${index}`;
	}

	function selectByIndex(index, e) {
		const option = options[index];
		if (!option || option.disabled) return;
		value = option.value;
		focusedIndex = index;
		onchange?.(option.value, e);
	}

	function handleKeydown(e) {
		if (e.key === 'Enter') {
			e.preventDefault();
			selectByIndex(focusedIndex, e);
			return;
		}

		const isHorizontal = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
		const isVertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
		if (!isHorizontal && !isVertical) return;
		e.preventDefault();

		const step = isHorizontal
			? (e.key === 'ArrowRight' ? 1 : -1)
			: (e.key === 'ArrowDown' ? columns : -columns);

		let next = focusedIndex;
		do {
			next += step;
			if (next < 0 || next >= options.length) return;
		} while (options[next]?.disabled);

		focusedIndex = next;
		focusFieldById(optionId(next));
	}
</script>

<div class="flex w-full flex-col gap-1" {...rest}>
	{#if heading}
		<div class="flex flex-col gap-0.5">
			<!-- svelte-ignore a11y_label_has_associated_control -->
			<label class="text-sm font-medium {disabled || value ? 'text-[#8C8D8F]' : 'text-[#262626]'}">
				{heading} {#if required}<span class="text-[#E72D2D]">*</span>{/if}
			</label>
			{#if subheading}
				<p class="text-sm text-[#8C8D8F]">{subheading}</p>
			{/if}
		</div>
	{/if}

	<div
		role="radiogroup"
		aria-label={heading || name}
		tabindex="-1"
		onkeydown={handleKeydown}
		class="grid"
		style:grid-template-columns={`repeat(${columns}, minmax(0, 1fr))`}
		style:gap
	>
		{#each options as option, index (option.value)}
			<div
				class="rounded-lg outline outline-2 outline-offset-2 outline-transparent transition-all focus-within:outline-[#D7CCFF]"
			>
				<RadioButton
					id={optionId(index)}
					{name}
					value={option.value}
					label={option.label}
					group={value}
					widthClass="w-full"
					disabled={disabled || option.disabled}
					{hasError}
					showBorder={true}
					onchange={(e) => selectByIndex(index, e)}
				/>
			</div>
		{/each}
	</div>
</div>
