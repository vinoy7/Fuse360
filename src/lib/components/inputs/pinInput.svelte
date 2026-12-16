<script>
	import { onMount } from 'svelte';
	// Props with defaults
	let {
		value = $bindable([]), // Bindable array to store PIN values
		length = 4, // Number of PIN digits
		gap = '8px', // Gap between input fields
		title = '', // Optional title
		idPrefix = '', // To Prevent same id being on same page
		errorMessage = '', // Error message to display
		showError = true, // Whether to show error message
		inputType = 'password', // Input type (password, text, number)
		disabled = false, // Whether inputs are disabled
		autoFocus = false, // Auto focus first input on mount
		inputStyle = '' // Additional custom styles for inputs
	} = $props();

	// Initialize the PIN array with empty strings if not provided
	onMount(() => {
		if (!value || value.length !== length) {
			value = Array(length).fill('');
		}
	});

	// Handle input change
	function handleInput(index, e) {
		const input = e.target;
		const newValue = input.value;

		// Only accept digits (if any character entered)
		if (newValue.length > 0 && !/^\d*$/.test(newValue)) {
			input.value = value[index] || ''; // Restore previous valid value
			return;
		}

		// Get the last character if multiple were pasted
		const digit = newValue.slice(-1);

		// Update the value array
		const newValues = [...value];
		newValues[index] = digit;
		value = newValues;

		// If digit entered and not last input, focus next
		if (digit && index < length - 1) {
			const nextInput = document.querySelector(`input[name="${idPrefix}-pin-${index + 1}"]`);
			if (nextInput) nextInput.focus();
		}
	}

	// Handle key events
	function handleKeyDown(index, e) {
		// Handle backspace
		if (e.key === 'Backspace') {
			if (!value[index] && index > 0) {
				// If current input is empty, focus previous
				const prevInput = document.querySelector(`input[name="${idPrefix}-pin-${index - 1}"]`);
				if (prevInput) {
					prevInput.focus();
					// Optional: clear the previous input
					// const newValues = [...value];
					// newValues[index - 1] = "";
					// value = newValues;
				}
			}
		}
		// Handle left arrow
		else if (e.key === 'ArrowLeft' && index > 0) {
			const prevInput = document.querySelector(`input[name="${idPrefix}-pin-${index - 1}"]`);
			if (prevInput) prevInput.focus();
		}
		// Handle right arrow
		else if (e.key === 'ArrowRight' && index < length - 1) {
			const nextInput = document.querySelector(`input[name="${idPrefix}-pin-${index + 1}"]`);
			if (nextInput) nextInput.focus();
		}
	}

	// Handle paste events (allows pasting full PIN)
	function handlePaste(e) {
		e.preventDefault();
		const pastedData = e.clipboardData.getData('text');

		// Filter only digits from pasted content
		const digits = pastedData.replace(/\D/g, '').split('').slice(0, length);

		// Fill in the available inputs with the digits
		const newValues = [...value];
		digits.forEach((digit, i) => {
			if (i < length) {
				newValues[i] = digit;
			}
		});
		value = newValues;

		// Focus the next empty input or the last one if all filled
		const nextEmptyIndex = newValues.findIndex((v) => !v);
		const focusIndex = nextEmptyIndex === -1 ? length - 1 : nextEmptyIndex;
		const inputToFocus = document.querySelector(`input[name="${idPrefix}-pin-${focusIndex}"]`);
		if (inputToFocus) inputToFocus.focus();
	}

	// Focus the first input on mount if autoFocus is true
	function focusFirstInput(node, shouldFocus) {
		if (autoFocus && shouldFocus) {
			setTimeout(() => {
				node.focus();
			}, 100);
		}
	}
</script>

<div class="pin-input-container flex h-[104px] flex-col">
	{#if title}
		<!-- Secondary once a digit is entered, like InputField labels. -->
		<h1
			class="mb-1 block text-center text-sm font-medium transition-colors {(value || []).some((d) => d !== '' && d != null) ? 'text-[#8C8D8F]' : 'text-[#262626]'}"
		>
			{title}
		</h1>
	{/if}

	<div class="flex justify-center" style="gap: {gap}">
		{#each Array(length) as _, i}
			<input
				type={inputType}
				autocomplete="off"
				name="{idPrefix}-pin-{i}"
				id="{idPrefix}-pin-{i}"
				maxlength="1"
				value={value[i] || ''}
				oninput={(e) => handleInput(i, e)}
				onkeydown={(e) => handleKeyDown(i, e)}
				onpaste={handlePaste}
				{disabled}
				use:focusFirstInput={i === 0}
				class="h-12 w-12 p-0 leading-none cursor-pointer rounded-lg border border-[#D4D4D6] text-center text-[32px]
                       hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_rgba(98,60,234,0.2)]
                       focus:ring-[#623CEA] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
				style={inputStyle}
			/>
		{/each}
	</div>

	{#if showError && errorMessage}
		<div class="mt-2 text-center text-sm text-red-600">
			{errorMessage}
		</div>
	{/if}
</div>
