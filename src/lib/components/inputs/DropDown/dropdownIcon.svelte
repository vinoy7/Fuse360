<script>
	// Props with default values
	let {
		isOpen = false,
		size = 20,
		disabled = false,
		onClick = () => {}
	} = $props();

	// Handle click with disabled state
	function handleClick(event) {
        event.stopPropagation();
		if (disabled) return;
		onClick(event);
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	class="flex cursor-pointer items-center {disabled
		? 'cursor-not-allowed opacity-50'
		: 'cursor-pointer'}"
	onclick={handleClick}
	role="button"
	tabindex="0"
	aria-label="Toggle dropdown"
>
	<svg
		class="dropdown-icon {isOpen ? 'rotate-open' : 'rotate-close'}"
		width={size}
		height={size}
		viewBox="0 0 20 20"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	>
		<path
			d="M5 7.5C6.31417 9.31733 7.85245 10.947 9.5749 12.3476C9.82473 12.5508 10.1753 12.5508 10.4251 12.3476C12.1476 10.947 13.6858 9.31733 15 7.5"
			stroke="#939596"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	</svg>
</div>

<style>
	@keyframes rotateOpen {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(-180deg);
		}
	}

	@keyframes rotateClose {
		from {
			transform: rotate(-180deg);
		}
		to {
			transform: rotate(0deg);
		}
	}

	.dropdown-icon {
		transition: transform 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94);
		will-change: transform;
	}

	.dropdown-icon.rotate-open {
		animation: rotateOpen 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
	}

	.dropdown-icon.rotate-close {
		animation: rotateClose 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
	}
</style>
