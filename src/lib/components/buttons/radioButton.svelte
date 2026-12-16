<script>
    let {
        id = null,
        group = $bindable(),
        value,
        name,
        label,
        onchange,
        widthClass = 'w-[130px]',
        hasError = false,
        showBorder = false,
        disabled = false,
    } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<label
    onmousedown={(e) => e.preventDefault()}
    class={`group flex items-center gap-2 rounded-lg bg-white px-2 py-2 pr-3 transition-all
    ${showBorder ? ' ' : 'shadow-[0px_1px_3px_0px_rgba(0,0,0,0.02),0px_0px_6px_0px_rgba(0,0,0,0.04)]'}
    ${showBorder ? 'border border-[#D4D4D6]' : ''}
    ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}
    ${widthClass}`}
>
    <input
        type="radio"
        {id}
        {name}
        {value}
        bind:group={group}
        {onchange}
        {disabled}
        class="sr-only"
    />
    
    {#if hasError}
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" stroke="#E72D2D" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    {:else if disabled && group === value}
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" fill="#F9FAFB" stroke="#E3E3E5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M12 17C14.7614 17 17 14.7614 17 12C17 9.23858 14.7614 7 12 7C9.23858 7 7 9.23858 7 12C7 14.7614 9.23858 17 12 17Z" fill="#E3E3E5"/>
        </svg>
    {:else if disabled}
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" fill="#F9FAFB" stroke="#E3E3E5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    {:else if group === value}
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" stroke="#623CEA" stroke-width="2"/>
            <circle cx="12" cy="12" r="6" fill="#623CEA"/>
        </svg>
    {:else}
        <svg class="block group-hover:hidden" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" stroke="#CACACC" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>

        <svg class="hidden group-hover:block" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12Z" fill="#F3F0FF"/>
            <path d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C6.75329 21.5 2.5 17.2467 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5Z" stroke="#A4A4A6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    {/if}

    <span class="text-base whitespace-nowrap {disabled ? 'text-[#C1C1C3]' : 'text-[#101828]'}">{label}</span>
</label>