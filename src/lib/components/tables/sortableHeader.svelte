<script>
    import CheckIcon from '$lib/components/icons/common/checkIcon.svelte';
    import InfoIcon from '$lib/components/icons/common/infoIcon.svelte';

    let {
        label = '',
        sortKey = '',
        currentSort = $bindable({ key: null, direction: null }),
        activeDropdown = $bindable(null),
        sortOptions = [],
        hasData = true,
        isSortableColumn = true,
        // Optional hint shown on a small info icon beside the label.
        infoTooltip = ''
    } = $props();

    let isHovered = $state(false);
    let showInfo = $state(false);
    let dropdownRef = $state(null);

    const isActive = $derived(currentSort.key === sortKey);
    const isDropdownOpen = $derived(activeDropdown === sortKey);

    function toggleDropdown(e) {
        e.stopPropagation();
        if (isDropdownOpen) {
            activeDropdown = null;
        } else {
            activeDropdown = sortKey;
        }
    }

    function handleSort(option) {
        if (option.value === 'clear') {
            currentSort = { key: null, direction: null };
        } else {
            currentSort = { key: sortKey, direction: option.direction };
        }
        activeDropdown = null;
    }

    function handleClickOutside(event) {
        if (isDropdownOpen && dropdownRef && !dropdownRef.contains(event.target)) {
            activeDropdown = null;
        }
    }

    $effect(() => {
        if (isDropdownOpen) {
            document.addEventListener('click', handleClickOutside);
            return () => document.removeEventListener('click', handleClickOutside);
        }
    });

</script>

{#snippet infoBadge()}
    {#if infoTooltip}
        <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
        <span
            class="relative inline-flex shrink-0 cursor-default"
            onmouseenter={() => { showInfo = true; isHovered = false; }}
            onmouseleave={() => { showInfo = false; isHovered = isSortableColumn; }}
            onclick={(e) => e.stopPropagation()}
        >
            <InfoIcon size={14} class="shrink-0" />
            {#if showInfo}
                <span
                    class="pointer-events-none absolute top-full left-1/2 z-9999 mt-2 w-max -translate-x-1/2 rounded-md bg-[#1E1E1F] px-2.5 py-2 text-center text-xs font-medium whitespace-normal text-white normal-case"
                >
                    {@html infoTooltip}
                </span>
            {/if}
        </span>
    {/if}
{/snippet}

{#if isSortableColumn}
    <div class="relative cursor-pointer" bind:this={dropdownRef}>
        <button
            class="flex cursor-pointer items-center gap-1.5 px-3 py-2.5 h-10 bg-[#F4F4F5] text-xs text-[#8C8D8F] whitespace-nowrap w-full"
            onclick={toggleDropdown}
            onmouseenter={() => (isHovered = true)} 
            onmouseleave={() => (isHovered = false)}
            disabled={sortOptions.length === 0 || !hasData}
        >
            <span
                class="transition-all w-fit px-1 py-0.5 flex items-center gap-1"
                class:bg-[#E3E3E5]={isDropdownOpen || isHovered}
                class:rounded={isDropdownOpen || isHovered}
            >
                <span
                class="text-xs font-medium  transition-colors duration-100"
                class:text-(--Font-Primary) ={isDropdownOpen || isHovered}
                    class:text-[#8C8D8F]={!isDropdownOpen && !isHovered}
                >
                    {label}
                </span>

                {@render infoBadge()}

                {#if isActive}
                    {#if currentSort.direction === 'asc'}
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="6"
                        height="9"
                        viewBox="0 0 6 9"
                        fill="none"
                    >
                        <path
                            d="M0.600098 2.54348C1.11736 1.8438 1.72306 1.21406 2.4021 0.669976C2.45819 0.624752 2.52805 0.600054 2.6001 0.599976M2.6001 0.599976C2.67215 0.600054 2.74201 0.624752 2.7981 0.669976C3.47713 1.21405 4.08284 1.84379 4.6001 2.54348M2.6001 0.599976V7.59998"
                            stroke="#262626"
                            stroke-width="1.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                        </svg>
                    {:else}
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="6"
                        height="9"
                        viewBox="0 0 6 9"
                        fill="none"
                    >
                        <path
                            d="M4.59961 5.65648C4.08235 6.35616 3.47664 6.98589 2.79761 7.52998C2.74152 7.5752 2.67166 7.5999 2.59961 7.59998M2.59961 7.59998C2.52756 7.5999 2.4577 7.5752 2.40161 7.52998C1.72257 6.9859 1.11687 6.35616 0.599609 5.65648M2.59961 7.59998L2.59961 0.599976"
                            stroke="#262626"
                            stroke-width="1.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                        </svg>
                    {/if}
                {:else if isDropdownOpen || isHovered}
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                            d="M7 6.4435C6.48274 5.74382 5.87704 5.11408 5.198 4.57C5.14191 4.52478 5.07205 4.50008 5 4.5C4.92795 4.50008 4.85809 4.52478 4.802 4.57C4.12297 5.11408 3.51726 5.74382 3 6.4435M5 4.5V11.5"
                            stroke="#262626"
                            stroke-width="1.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                        <path
                            d="M9 9.5565C9.51726 10.2562 10.123 10.8859 10.802 11.43C10.8581 11.4752 10.9279 11.4999 11 11.5C11.0721 11.4999 11.1419 11.4752 11.198 11.43C11.877 10.8859 12.4827 10.2562 13 9.5565M11 11.5L11 4.5"
                            stroke="#262626"
                            stroke-width="1.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                {/if}
            </span>
        </button>

        {#if isDropdownOpen && hasData}
        <div
            class="absolute top-full left-2.5 mt-[-5px] flex w-[180px] flex-col gap-1 rounded-lg bg-white p-2
                   shadow-[0px_0px_3px_0px_rgba(0,0,0,0.06),0px_4px_16px_0px_rgba(0,0,0,0.08)] z-9999"
        >
                {#each sortOptions as option}
                    {@const optionSelected = isActive && option.direction === currentSort.direction}
                    <button
                        class="group flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-sm text-[#262626] duration-100"
                        class:hover:bg-[#F3F0FF]={option.value !== 'clear'}
                        class:hover:bg-[#FFF8F7]={option.value === 'clear'}
                        onclick={() => handleSort(option)}
                    >
                        {#if option.direction === 'asc'}
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            class={optionSelected ? 'text-[#262626]' : 'text-[#8C8D8F]'}
                        >
                            <path
                                d="M12 6.644C10.963 5.32938 9.75148 4.14865 8.39621 3.13095C8.27995 3.04365 8.13998 3 8 3M4 6.644C5.03704 5.32938 6.24852 4.14865 7.60379 3.13095C7.72005 3.04365 7.86002 3 8 3M8 3L8 13"
                                stroke="currentColor"
                                stroke-width="1.25"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            />
                        </svg>
                        {:else if option.direction === 'desc'}
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            class={optionSelected ? 'text-[#262626]' : 'text-[#8C8D8F]'}
                        >
                            <path
                                d="M4 9.356C5.03704 10.6706 6.24852 11.8514 7.60379 12.869C7.72005 12.9564 7.86002 13 8 13M12 9.356C10.963 10.6706 9.75148 11.8514 8.39621 12.869C8.27995 12.9564 8.13998 13 8 13M8 13L8 3"
                                stroke="currentColor"
                                stroke-width="1.25"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            />
                        </svg>
                        {:else if option.value === 'clear'}
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            class="text-[#8C8D8F] transition-colors duration-100 group-hover:text-[#E72D2D]"
                        >
                            <path
                                d="M4 12L8 8M8 8L12 4M8 8L4 4M8 8L12 12"
                                stroke="currentColor"
                                stroke-width="1.2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            />
                        </svg>
                        {/if}

                        <span
                            class="text-sm font-normal"
                            class:text-[#8C8D8F]={option.value === 'clear'}
                            class:group-hover:text-[#E72D2D]={option.value === 'clear'}
                        >
                            {option.label}
                        </span>

                        {#if optionSelected}
                            <CheckIcon class="ml-auto shrink-0" />
                        {/if}
                    </button>
                {/each}
            </div>
        {/if}
    </div>
{:else}
    <div class="flex items-center gap-1.5 px-3 py-2.5 h-10 bg-[#F4F4F5] text-xs text-[#8C8D8F] whitespace-nowrap w-full cursor-default">
        <span class="w-fit px-1 py-0.5 flex items-center gap-1">
            <span class="text-xs font-medium text-[#8C8D8F]">
                {label}
            </span>
            {@render infoBadge()}
        </span>
    </div>
{/if}