<script>
	import { handleEnterKey, handleVerticalArrowKey } from '$lib/utils/keyboardNav';

	let {
		value = $bindable(),
		widthClass = 'w-20',
		hasError = false,
		disabled = false,
		autoFilled = false,
		nextFieldId = null,
		upFieldId = null,
		downFieldId = null,
		onEnter = null,
		onArrowLeft = null,
		allowDecimal = false,
		groupThousands = false,
		placeholder = '0',
		oninput,
		onfocus,
		onblur,
		...rest
	} = $props();

	function withCommas(raw) {
		if (raw === null || raw === undefined || raw === '') return '';
		if (!groupThousands) return String(raw);
		const [whole, ...rest] = String(raw).split('.');
		const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
		return rest.length ? `${grouped}.${rest.join('')}` : grouped;
	}

	let displayValue = $derived(allowDecimal ? withCommas(value) : (value ?? ''));

	function handleInput(e) {
		if (allowDecimal) {
			const input = e.target;
			// Keep the caret after the same digit once commas are re-inserted.
			const charsBeforeCaret = input.value
				.slice(0, input.selectionStart ?? input.value.length)
				.replace(/[^0-9.]/g, '').length;

			const [whole, ...rest] = input.value.replace(/[^0-9.]/g, '').split('.');
			const cleaned = rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
			value = cleaned === '' ? null : cleaned;

			const formatted = withCommas(value);
			input.value = formatted;
			let caret = 0;
			for (let seen = 0; caret < formatted.length && seen < charsBeforeCaret; caret++) {
				if (formatted[caret] !== ',') seen++;
			}
			input.setSelectionRange(caret, caret);
			oninput?.(e);
			return;
		}

		const digits = e.target.value.replace(/[^0-9]/g, '');
		value = digits === '' ? null : parseInt(digits, 10);
		e.target.value = value ?? '';
		oninput?.(e);
	}

	// Spreadsheet-style editing: focusing selects the value so typing replaces it.
	// The click that focused the field would otherwise clear that selection on
	// mouseup, so that one mouseup is swallowed; later clicks place the caret.
	let focusingClick = false;

	function handleMousedown(e) {
		focusingClick = document.activeElement !== e.currentTarget;
	}

	function handleMouseup(e) {
		if (focusingClick) e.preventDefault();
		focusingClick = false;
	}

	function handleFocus(e) {
		e.target.placeholder = '';
		e.target.select();
		onfocus?.(e);
	}

	function handleBlur(e) {
		e.target.placeholder = value ? '' : placeholder;
		onblur?.(e);
	}

	function handleKeydown(e) {
		if (['e', 'E', '+', '-', ...(allowDecimal ? [] : ['.'])].includes(e.key)) {
			e.preventDefault();
			return;
		}
		// onEnter takes over Enter entirely when the caller needs it to do more
		// than move focus (e.g. append a row first, then focus into it).
		if (e.key === 'Enter' && onEnter) {
			e.preventDefault();
			onEnter(e);
			return;
		}
		if (e.key === 'ArrowLeft' && onArrowLeft && e.target.selectionStart === 0) {
			e.preventDefault();
			onArrowLeft(e);
			return;
		}
		handleEnterKey(e, nextFieldId);
		handleVerticalArrowKey(e, upFieldId, downFieldId ?? nextFieldId);
	}
</script>

<input
	type="text"
	inputmode="numeric"
	{placeholder}
	autocomplete="off"
	autocorrect="off"
	autocapitalize="off"
	spellcheck="false"
	value={displayValue}
	{disabled}
	onwheel={(e) => e.currentTarget.blur()}
	onfocus={handleFocus}
	onmousedown={handleMousedown}
	onmouseup={handleMouseup}
	onblur={handleBlur}
	onkeydown={handleKeydown}
	oninput={handleInput}
	class="{widthClass} h-8 rounded-lg border px-3 text-sm transition-colors placeholder:text-[#8C8D8F] focus:ring-0 focus:outline-none
		{autoFilled
			? disabled
				? 'auto-filled-ring auto-filled-ring-disabled cursor-not-allowed border-transparent bg-[#FAFAFA] text-[#8C8D8F]'
				: 'auto-filled-ring border-transparent bg-white text-[#262626]'
			: disabled
				? 'cursor-not-allowed border-[#D4D4D6] bg-[#FAFAFA] text-[#C1C1C3] placeholder:text-[#C1C1C3]'
				: hasError
					? 'border-[#E72D2D] bg-white text-[#262626] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)]'
					: 'border-[#D4D4D6] bg-white text-[#262626] hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33]'}"
	{...rest}
/>

<style>
	@property --auto-fill-angle {
		syntax: '<angle>';
		inherits: false;
		initial-value: 37.75deg;
	}

	.auto-filled-ring {
		--auto-fill-bg: white;
		background-image:
			linear-gradient(var(--auto-fill-bg), var(--auto-fill-bg)),
			linear-gradient(var(--auto-fill-angle), #4726bf 15.49%, #6947e5 50.17%, #8b7bf8 84.85%);
		background-origin: border-box;
		background-clip: padding-box, border-box;
		animation: auto-fill-rotate 2.4s linear infinite;
	}

	.auto-filled-ring-disabled {
		--auto-fill-bg: #fafafa;
	}

	@keyframes auto-fill-rotate {
		to {
			--auto-fill-angle: 397.75deg;
		}
	}
</style>
