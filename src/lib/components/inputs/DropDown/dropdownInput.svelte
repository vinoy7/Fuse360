<script>
    import DropdownIcon from './dropdownIcon.svelte';
    import DropdownListPlain from './dropdownListPlain.svelte';
    import { focusFieldById } from '$lib/utils/keyboardNav';
    let {
        children,
        id = null,
        title = 'Dropdown',
        selectedValue = '',
        isSearchable = false,
        inputValue = $bindable(''),
        value = $bindable(''),
        placeholder = 'Select role',
        isMandatory = true,
        showError = false,
        openTop = false,
        errorMessage = 'Pass Error Message',
        dropdownVisibility = $bindable(false),
        dropdownTrigger,
        maxHeight = '232px',
        variant = 'full',
        width = 'w-full',
        dropdownWidth = null,
        customError = '',
        isDisabled = false,
        hasSelectAll = false,
        selectAllState = 'none',
        onSelectAll = null,
        isClearable = false,
        onClear = null,
        nextFieldId = null,
        // Height (and matching vertical padding) of the input / button control.
        inputHeightClass = 'h-10 py-2',
        // Drop the chevron affordance (e.g. inline search cells).
        hideChevron = false,
        // Vertical gap (px) between the control and the open dropdown list.
        dropdownGap = 6,
        // Extra classes for the input / button control (e.g. 'cursor-default').
        inputExtraClass = '',
        // When false, the list keeps its `maxHeight` instead of being capped to
        // ~5 visible rows.
        capVisibleItems = true,
        // Optional snippet pinned at the top of the open list, above Select All
        // (e.g. vendor group pills in multi-select vendor dropdowns).
        listHeader = null
    } = $props();

    let isFocused = $state(false);
    let dropdownContainer = $state(null);
    let buttonRef = $state(null);
    let inputRef = $state(null);
    let dropdownListEl = $state(null);
    let itemsContainerEl = $state(null);
    // Sticky "Select All" row, kept outside itemsContainerEl so it doesn't
    // scroll; still the first stop for arrow-key navigation.
    let selectAllContainerEl = $state(null);
    let hasError = $derived(showError || (customError && customError.length > 0));
    let highlightedIndex = $state(-1);

    function getOptionEls() {
        if (!itemsContainerEl) return [];
        // Checkbox rows (DropdownListPlain hasCheckbox) nest a second <button>
        // inside the row for the checkbox icon itself — querying all buttons
        // would count each row twice. Each option is a direct child wrapping
        // exactly one top-level button, so scope the query to that.
        const rows = [
            ...(selectAllContainerEl ? selectAllContainerEl.children : []),
            ...itemsContainerEl.children
        ];
        return rows
            .map((child) => child.matches('button') ? child : child.querySelector(':scope > button'))
            .filter((el) => el && !el.disabled);
    }

    function clearHighlight() {
        highlightedIndex = -1;
        getOptionEls().forEach((el) => el.classList.remove('bg-[#F3F0FF]'));
    }

    function applyHighlight(index) {
        const options = getOptionEls();
        if (options.length === 0) return;
        options.forEach((el) => el.classList.remove('bg-[#F3F0FF]'));
        highlightedIndex = ((index % options.length) + options.length) % options.length;
        const el = options[highlightedIndex];
        el.classList.add('bg-[#F3F0FF]');
        el.scrollIntoView({ block: 'nearest' });
    }

    function focusNextField() {
        focusFieldById(nextFieldId);
    }

    function openAndHighlightFirst() {
        if (!dropdownVisibility && dropdownTrigger) dropdownTrigger();
        requestAnimationFrame(() => applyHighlight(0));
    }

    function handleTriggerKeydown(e) {
        if (isDisabled) return;
        if (!dropdownVisibility) {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                openAndHighlightFirst();
            }
            return;
        }

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            applyHighlight(highlightedIndex + 1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            applyHighlight(highlightedIndex - 1);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const options = getOptionEls();
            if (highlightedIndex >= 0 && options[highlightedIndex]) {
                options[highlightedIndex].click();
            }
            // Multi-select dropdowns (checkboxes) stay open on Enter so the user
            // can keep toggling more options; only a single-select closes and
            // advances, since one Enter there completes the choice.
            if (!hasSelectAll) {
                clearHighlight();
                dropdownVisibility = false;
                focusNextField();
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            clearHighlight();
            dropdownVisibility = false;
        } else if (e.key === 'Tab') {
            clearHighlight();
            dropdownVisibility = false;
        }
    }

    const VISIBLE_ITEM_COUNT = 5;

    function applyVisibleItemCap() {
        if (!dropdownListEl) return;
        dropdownListEl.style.maxHeight = maxHeight;

        const items = itemsContainerEl ? Array.from(itemsContainerEl.children) : [];
        if (items.length === 0) return;

        if (items.length <= VISIBLE_ITEM_COUNT) {
            dropdownListEl.style.maxHeight = 'none';
            return;
        }

        const containerTop = dropdownListEl.getBoundingClientRect().top;
        const lastVisibleItemBottom = items[VISIBLE_ITEM_COUNT - 1].getBoundingClientRect().bottom;
        // Both rects are viewport-relative, so if the list is already scrolled
        // (e.g. re-measured mid-interaction after clicking an item further
        // down — see the MutationObserver below), lastVisibleItemBottom has
        // shifted up by however much was scrolled while containerTop hasn't
        // moved, making the gap between them shrink toward zero/negative and
        // the dropdown visibly collapse. Adding scrollTop back converts the
        // gap to the scroll-independent (as-if-scrolled-to-top) height.
        // +8 accounts for the items wrapper's bottom padding (p-2) below the last visible row.
        const unscrolledHeight = (lastVisibleItemBottom - containerTop) + dropdownListEl.scrollTop;
        dropdownListEl.style.maxHeight = `${Math.ceil(unscrolledHeight) + 8}px`;
    }

    function handleChevronClick(event) {
        if (isDisabled) return;
        event.stopPropagation();
        if (dropdownTrigger) {
            dropdownTrigger();
        }

        if (dropdownVisibility) {
            if (isSearchable && inputRef) {
                inputRef.focus();
            } else if (buttonRef) {
                buttonRef.focus();
            }
        }
    }

    let suppressAutoOpen = false;

    function handlePointerDown() {
        // Mouse-driven focus already opens via the trigger's onclick; only
        // keyboard-driven focus (Enter from a previous field) should auto-open.
        suppressAutoOpen = true;
    }

    function handleFocus(event) {
        if (isDisabled) return;
        isFocused = true;
        if (isSearchable && event.target) {
            event.target.select();
        }
        if (!suppressAutoOpen && !dropdownVisibility) {
            openAndHighlightFirst();
        }
        suppressAutoOpen = false;
    }

    function handleBlur() {
        isFocused = false;
    }

    function handleWindowClick(event) {
        if (
            dropdownVisibility &&
            dropdownContainer &&
            !dropdownContainer.contains(event.target) &&
            dropdownListEl &&
            !dropdownListEl.contains(event.target)
        ) {
            dropdownVisibility = false;
            clearHighlight();
        }
    }

    function handleInput(e) {
        if (isDisabled) return;
        if (!dropdownVisibility) {
            dropdownVisibility = true;
        }
    }

    function handleInputClick(e) {
        if (isDisabled) return;
        if (dropdownTrigger) dropdownTrigger();
        e.currentTarget.select();
    }

    function handleClear(event) {
        event.stopPropagation();
        value = '';
        inputValue = '';
        selectedValue = '';
        if (onClear) onClear();
    }

    $effect(() => {
        if (dropdownVisibility && dropdownListEl && (buttonRef || inputRef)) {
            const refElement = isSearchable ? inputRef : buttonRef;

            const updatePos = () => {
                const rect = refElement.getBoundingClientRect();
                const viewportHeight = window.innerHeight;
                const bottomOffset = 90;
                dropdownListEl.style.position = 'fixed';
                dropdownListEl.style.visibility = 'hidden';
                if (capVisibleItems) {
                    applyVisibleItemCap();
                } else {
                    dropdownListEl.style.maxHeight = maxHeight;
                }
                if (dropdownWidth) {
                    dropdownListEl.style.width = dropdownWidth;
                } else {
                    dropdownListEl.style.width = `${rect.width}px`;
                }
                const dropdownHeight = dropdownListEl.offsetHeight;
                const gap = dropdownGap;
                const spaceBelow = viewportHeight - rect.bottom - gap - bottomOffset;
                const spaceAbove = rect.top - gap;
                const shouldOpenUp = spaceBelow < dropdownHeight && spaceAbove > dropdownHeight;
                if (shouldOpenUp || openTop) {
                    dropdownListEl.style.top = `${rect.top - dropdownHeight - gap}px`;
                } else {
                    dropdownListEl.style.top = `${rect.bottom + gap}px`;
                }
                dropdownListEl.style.left = `${rect.left}px`;
                dropdownListEl.style.zIndex = '60';
                dropdownListEl.style.visibility = 'visible';
            };
            // Capture-phase 'scroll' fires for the dropdown list's own internal
            // scroll too (scroll events don't bubble, but capturing listeners on
            // ancestors still see them). Without this guard, scrolling the list
            // itself re-triggers updatePos/applyVisibleItemCap mid-scroll, which
            // remeasures item positions off their now-shifted rects and yanks the
            // whole dropdown around. Only reposition for scrolls outside the list.
            const handleScroll = (event) => {
                if (dropdownListEl && dropdownListEl.contains(event.target)) return;
                updatePos();
            };

            // The item cap is measured off itemsContainerEl's actual DOM
            // children, which aren't a tracked reactive value — if the list
            // opens while its content is still a loading placeholder (e.g.
            // "Loading Vendors...", well under VISIBLE_ITEM_COUNT), the cap
            // is set to 'none' and never revisited once the real items
            // render in, since dropdownVisibility itself didn't change.
            // Observing the container directly re-measures whenever its
            // children actually change, regardless of why.
            let observer = null;
            if (itemsContainerEl) {
                observer = new MutationObserver(() => updatePos());
                observer.observe(itemsContainerEl, { childList: true, subtree: true });
            }

            requestAnimationFrame(updatePos);
            window.addEventListener('scroll', handleScroll, true);
            window.addEventListener('resize', updatePos);
            return () => {
                window.removeEventListener('scroll', handleScroll, true);
                window.removeEventListener('resize', updatePos);
                observer?.disconnect();
            };
        }
    });
</script>

<svelte:window onclick={handleWindowClick} />

<div
    class="relative {width === 'w-full' ? 'mx-auto' : ''} {variant === 'full' ? 'h-[86px]' : 'h-auto'} {width}"
    bind:this={dropdownContainer}
>
    {#if variant === 'full'}
        <h1
            class="mb-1 inline-block text-sm font-medium
    {isDisabled || selectedValue.length > 0 || inputValue.length > 0 || dropdownVisibility
                ? 'text-[#8C8D8F]'
                : 'text-[#262626]'}"
        >
            {title}
            {#if isMandatory}
                <span class="text-[#E72D2D]">*</span>
            {/if}
        </h1>
    {/if}
    <div class="relative w-full">
        {#if isSearchable}
            <input
                bind:this={inputRef}
                {id}
                bind:value={inputValue}
                onpointerdown={handlePointerDown}
                onclick={handleInputClick}
                oninput={handleInput}
                onfocus={handleFocus}
                onblur={handleBlur}
                onkeydown={handleTriggerKeydown}
                {placeholder}
                disabled={isDisabled}
                autocomplete="off"
                class="flex {inputHeightClass} w-full rounded-lg border pl-3 text-left focus:ring-0 focus:outline-none
                {inputExtraClass}
                {isClearable && (selectedValue || value || inputValue) ? 'pr-16' : hideChevron ? 'pr-3' : 'pr-9'}
                {isDisabled
                    ? 'cursor-not-allowed border-[#D4D4D6] bg-[#FAFAFA] text-[#C1C1C3] placeholder:text-[#C1C1C3]'
                    : 'bg-white'}
                {hasError && !isDisabled
                    ? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)]'
                    : dropdownVisibility && !isDisabled
                        ? 'border-[#623CEA] shadow-[0px_0px_0px_2px_#623CEA33] focus:border-[#623CEA]'
                        : !isDisabled
                            ? 'border-[#D4D4D6] hover:border-[#A4A4A6]'
                            : ''}"
            />
            {#if !hideChevron || isClearable}
            <div
                class="absolute inset-y-0 right-0 flex items-center px-3 gap-2 {isDisabled
                    ? 'pointer-events-none'
                    : ''}"
            >
                {#if isClearable && (selectedValue || value || inputValue)}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="group cursor-pointer flex items-center justify-center" onclick={handleClear}>
                        <svg xmlns="http://www.w3.org/2000/svg" style="width: 15.25px; height: 15.25px;" viewBox="0 0 17 17" fill="none">
                            <path d="M5.875 10.875L8.375 8.375M8.375 8.375L10.875 5.875M8.375 8.375L5.875 5.875M8.375 8.375L10.875 10.875M8.375 16C6.35272 16 4.41328 15.1967 2.98331 13.7667C1.55335 12.3367 0.75 10.3973 0.75 8.375C0.75 6.35272 1.55335 4.41328 2.98331 2.98331C4.41328 1.55335 6.35272 0.75 8.375 0.75C10.3973 0.75 12.3367 1.55335 13.7667 2.98331C15.1967 4.41328 16 6.35272 16 8.375C16 10.3973 15.1967 12.3367 13.7667 13.7667C12.3367 15.1967 10.3973 16 8.375 16Z" stroke="#939596" class="group-hover:stroke-[#4E30BB] transition-colors" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </div>
                {/if}
                {#if !hideChevron}
                    <DropdownIcon isOpen={dropdownVisibility} onClick={handleChevronClick} {isDisabled} />
                {/if}
            </div>
            {/if}
        {:else}
            <button
                type="button"
                bind:this={buttonRef}
                {id}
                onpointerdown={handlePointerDown}
                onclick={dropdownTrigger}
                onfocus={handleFocus}
                onblur={handleBlur}
                onkeydown={handleTriggerKeydown}
                disabled={isDisabled}
                class="flex {inputHeightClass} w-full items-center rounded-lg border pl-3 text-left focus:ring-0 focus:outline-none
                {inputExtraClass}
                {isClearable && (selectedValue || value || inputValue) ? 'pr-16' : hideChevron ? 'pr-3' : 'pr-9'}
                {isDisabled
                    ? 'cursor-not-allowed border-[#D4D4D6] bg-[#F4F4F5] text-[#A4A4A6]'
                    : 'cursor-pointer bg-white'}
                {hasError && !isDisabled
                    ? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)]'
                    : dropdownVisibility && !isDisabled
                        ? 'border-[#623CEA] shadow-[0px_0px_0px_2px_#623CEA33] focus:border-[#623CEA]'
                        : !isDisabled
                            ? 'border-[#D4D4D6] hover:border-[#A4A4A6]'
                            : ''}"
            >
                {#if !selectedValue}
                    <p class="w-full min-w-0 truncate {isDisabled ? 'text-[#C1C1C3]' : 'text-[#8C8D8F]'}">{placeholder}</p>
                {:else}
                    <p class:lowercase={variant === 'compact'} class="w-full min-w-0 truncate {isDisabled ? 'text-[#C1C1C3]' : ''}">
                        {selectedValue}
                    </p>
                {/if}
            </button>
            {#if !hideChevron || isClearable}
            <div
                class="absolute inset-y-0 right-0 flex items-center px-3 gap-2 {isDisabled
                    ? 'pointer-events-none'
                    : ''}"
            >
                {#if isClearable && (selectedValue || value || inputValue)}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="group cursor-pointer flex items-center justify-center" onclick={handleClear}>
                        <svg xmlns="http://www.w3.org/2000/svg" style="width: 15.25px; height: 15.25px;" viewBox="0 0 17 17" fill="none">
                            <path d="M5.875 10.875L8.375 8.375M8.375 8.375L10.875 5.875M8.375 8.375L5.875 5.875M8.375 8.375L10.875 10.875M8.375 16C6.35272 16 4.41328 15.1967 2.98331 13.7667C1.55335 12.3367 0.75 10.3973 0.75 8.375C0.75 6.35272 1.55335 4.41328 2.98331 2.98331C4.41328 1.55335 6.35272 0.75 8.375 0.75C10.3973 0.75 12.3367 1.55335 13.7667 2.98331C15.1967 4.41328 16 6.35272 16 8.375C16 10.3973 15.1967 12.3367 13.7667 13.7667C12.3367 15.1967 10.3973 16 8.375 16Z" stroke="#939596" class="group-hover:stroke-[#4E30BB] transition-colors" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </div>
                {/if}
                {#if !hideChevron}
                    <DropdownIcon isOpen={dropdownVisibility} onClick={handleChevronClick} {isDisabled} />
                {/if}
            </div>
            {/if}
        {/if}
    </div>
    {#if dropdownVisibility && !isDisabled}
        <div
            bind:this={dropdownListEl}
            style="max-height: {maxHeight};"
            class="custom-scrollbar flex w-full flex-col overflow-y-auto rounded-lg bg-[#FFFFFF] shadow-[0px_4px_32px_-2px_rgba(0,0,0,0.06),0px_0px_4px_0px_rgba(0,0,0,0.04)]"
        >
            {#if hasSelectAll || listHeader}
                <!-- Pinned above the scrolling options: an optional header (e.g.
                     vendor group pills), then Select All. -->
                <div class="sticky top-0 z-10 bg-[#FFFFFF]">
                    {#if listHeader}
                        {@render listHeader()}
                        <div class="border-b border-[#EDEDED]"></div>
                    {/if}
                    {#if hasSelectAll}
                        <div class="px-2 pt-1" bind:this={selectAllContainerEl}>
                            <DropdownListPlain
                                title="Select All"
                                hasCheckbox={true}
                                isSelected={selectAllState === 'all'}
                                isIndeterminate={selectAllState === 'partial'}
                                handleClick={onSelectAll}
                            />
                        </div>
                    {/if}
                </div>
                {#if hasSelectAll}
                    <div class="border-b border-[#EDEDED]"></div>
                {/if}
                <div class="flex flex-col gap-1 p-2" bind:this={itemsContainerEl}>
                    {@render children()}
                </div>
            {:else}
                <div class="flex flex-col gap-1 p-2" bind:this={itemsContainerEl}>
                    {@render children()}
                </div>
            {/if}
        </div>
    {/if}
    {#if variant === 'full'}
        <div class="mt-0.5 text-sm text-[#E72D2D]">
            {#if showError}
                {errorMessage}
            {/if}
        </div>
    {/if}
</div>

<style>
    .custom-scrollbar::-webkit-scrollbar {
        width: 4px;
    }
    .custom-scrollbar::-webkit-scrollbar-track {
        background: transparent;
    }
    .custom-scrollbar::-webkit-scrollbar-thumb {
        background: #ededed;
        border-radius: 8px;
        height: 96px;
    }
</style>
