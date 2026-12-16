<script>
    import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';

    let { 
        id, 
        label, 
        value = $bindable(), 
        error, 
        description, 
        placeholder, 
        type = 'text', 
        isMandatory = true, 
        inputRef = $bindable(),
        truncateError = false, 
        isDisabled = false,  
        prefix = '', 
        variant = 'default',
        groupThousands = false,
        oninput,
        onblur, 
        onkeydown,
        ...rest 
    } = $props();

    let isFocused = $state(false);

    let labelColor = $derived(
        (variant === 'vat' && isDisabled) ? 'text-[#C1C1C3]' :
        (variant === 'vat') ? 'text-[#8C8D8F]' :
        (isFocused || (value && value.toString().trim().length > 0)) 
        ? 'text-[#8C8D8F]' 
        : 'text-[#262626]'
    );

    let vatValue = $derived(formatAndSplitMonetaryValue(value));

    let displayPlaceholder = $derived(isFocused ? '' : placeholder);

    function handleFocus() {
        if (!isDisabled && variant !== 'vat') isFocused = true;
    }

    function handleBlur() {
        isFocused = false;
        if (onblur) onblur();
    }

    // With `groupThousands`, the field shows 10,000 while the bound value stays
    // the raw 10000, so callers parse and save it as before.
    function withCommas(raw) {
        if (raw === null || raw === undefined || raw === '') return '';
        const [whole, ...decimals] = String(raw).split('.');
        const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return decimals.length ? `${grouped}.${decimals.join('')}` : grouped;
    }

    function getInputValue() {
        return groupThousands ? withCommas(value) : value;
    }

    function setInputValue(next) {
        value = groupThousands ? String(next).replace(/,/g, '') : next;
    }

    // The caller's oninput sees the value without commas (and may clean it);
    // the commas are then put back with the caret after the same character.
    function handleInput(e) {
        if (!groupThousands) {
            oninput?.(e);
            return;
        }
        const input = e.target;
        const charsBeforeCaret = input.value
            .slice(0, input.selectionStart ?? input.value.length)
            .replace(/[^0-9.]/g, '').length;

        input.value = input.value.replace(/,/g, '');
        oninput?.(e);
        value = input.value;

        const formatted = withCommas(input.value);
        input.value = formatted;
        let caret = 0;
        for (let seen = 0; caret < formatted.length && seen < charsBeforeCaret; caret++) {
            if (formatted[caret] !== ',') seen++;
        }
        input.setSelectionRange(caret, caret);
    }
</script>

<div class="flex flex-col w-full">
    <!-- svelte-ignore a11y_label_has_associated_control -->
    <label class="mb-1 h-5 text-sm font-medium transition-colors {labelColor}">
        {label} 
        {#if isMandatory}<span class="text-[#E72D2D]"> *</span>{/if}
    </label>    
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    {#if variant === 'vat'}
        <div class="flex h-10 w-full cursor-default items-center rounded-lg border-none bg-[#EDEDED] px-3 py-2 ">
            <span class="mr-1 font-medium {isDisabled ? 'text-[#C1C1C3]' : 'text-[#262626]'} text-base">SR</span>
            <span class="font-medium  {isDisabled ? 'text-[#C1C1C3]' : 'text-[#262626]'} text-base">{vatValue.whole}.</span>
            <span class="mt-px font-medium {isDisabled ? 'text-[#C1C1C3]' : 'text-[#262626]'} text-sm">{vatValue.decimal}</span>
        </div>
    {:else if prefix}
        <div 
            class="flex h-10 w-full cursor-text items-center rounded-lg border px-3 py-2 transition-colors
            {isDisabled
                ? 'bg-[#F4F4F5] border-[#D4D4D6] cursor-not-allowed'
                : `bg-white ${
                    error 
                        ? 'border-[#E72D2D] focus-within:border-[#E72D2D] focus-within:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)] focus-within:ring-[#E72D2D]'
                        : 'border-[#D4D4D6] hover:border-[#A4A4A6] focus-within:border-[#623CEA] focus-within:shadow-[0px_0px_0px_2px_#623CEA33]'
                }`
            }"
            onclick={() => inputRef && inputRef.focus()}
        >
            <span class="whitespace-nowrap {isDisabled ? 'text-[#A4A4A6]' : 'text-[#262626]'}">
                {prefix}
            </span>
            <input
                bind:this={inputRef}
                {id}
                {type}
                placeholder={displayPlaceholder}
                disabled={isDisabled}
                autocomplete="off"
                class="ml-0.5 w-full border-none bg-transparent p-0 outline-none focus:ring-0 placeholder:text-[#8C8D8F] {isDisabled ? 'cursor-not-allowed text-[#A4A4A6]' : 'text-[#262626]'}"
                bind:value={getInputValue, setInputValue}
                oninput={handleInput}
                onfocus={handleFocus}
                onblur={handleBlur}
                onkeydown={onkeydown}
                {...rest}
            />
        </div>
    {:else}
        <input
            bind:this={inputRef}
            {id}
            {type}
            placeholder={displayPlaceholder}
            disabled={isDisabled}
            autocomplete="off"
            class="h-10 w-full px-3 py-2 focus:outline-none focus:ring-0
                {isDisabled
                    ? 'cursor-not-allowed rounded-lg border border-[#D4D4D6] bg-[#F4F4F5] text-[#A4A4A6] placeholder:text-[#8C8D8F]'
                    : `cursor-text rounded-lg border border-[#D4D4D6] bg-white text-[#262626] placeholder:text-[#8C8D8F] ${
                        error 
                            ? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)] focus:ring-[#E72D2D]'
                            : 'hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33]'
                    }`
                }
            " 
            bind:value={getInputValue, setInputValue}
            oninput={handleInput}
            onfocus={handleFocus}
            onblur={handleBlur}
            onkeydown={onkeydown}
            {...rest}
        />
    {/if}

    <div class="mt-0.5 min-h-5 flex items-start w-full overflow-hidden">
        {#if error}
            <span
                class={`text-[#E72D2D] text-sm block ${truncateError ? 'whitespace-nowrap w-full' : ''}`}
                style={truncateError ? "letter-spacing: -0.03em;" : ""}
                title={error}
            >
                {error}
            </span>
        {:else if description}
            <span class="text-[#8C8D8F] text-sm block tracking-tight">
                {description}
            </span>
        {/if}
    </div>
</div>