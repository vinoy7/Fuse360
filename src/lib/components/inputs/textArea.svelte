<script>
    let { 
        id, 
        label, 
        value = $bindable(), 
        error, 
        placeholder, 
        rows = 4, 
        isMandatory = true,
        inputRef = $bindable(),
        truncateError = false,
        // Paints the error border without showing a message — for a mandatory
        // field that should read as incomplete while focused, before the user
        // has tried to submit.
        showErrorStyle = false,
        oninput,
        onfocus,
        onblur,
        onkeydown,
        ...rest 
    } = $props();

    let isFocused = $state(false);

    let labelColor = $derived(
        (isFocused || (value && value.toString().trim().length > 0)) 
        ? 'text-[#8C8D8F]' 
        : 'text-[#262626]'
    );

    function handleFocus() {
        isFocused = true;
        if (onfocus) onfocus();
    }

    function handleBlur() {
        isFocused = false;
        if (onblur) onblur();
    }
</script>

<div class="flex flex-col w-full">
    <!-- svelte-ignore a11y_label_has_associated_control -->
    <label class="h-5 mb-1 text-sm font-medium {labelColor} transition-colors">
        {label} 
        {#if isMandatory}<span class="text-[#E72D2D]"> *</span>{/if}
    </label>    
    
   <textarea 
    bind:this={inputRef}
    {id}
    {rows}
    {placeholder}
    class="w-full rounded-lg border bg-white px-3 py-2 text-[#262626] placeholder:text-[#8C8D8F] cursor-text resize-none
        {error || showErrorStyle
            ? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)] focus:ring-[#E72D2D]'
            : 'border-[#D4D4D6] hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33]'
        }
        focus:ring-0 focus:outline-none" 
    bind:value={value} 
    oninput={oninput}
    onfocus={handleFocus}
    onblur={handleBlur}
    onkeydown={onkeydown}
    {...rest}
></textarea>

    
    <div class="mt-0.5 h-5 flex items-start w-full overflow-hidden">
        {#if error}
          <span
            class={
                `text-[#E72D2D] text-sm block ${
                    truncateError
                        ? 'whitespace-nowrap w-full'
                        : ''
                }`
            }
            style={truncateError ? "letter-spacing: -0.03em;" : ""}
            title={error}
        >
            {error}
        </span>
        {/if}
    </div>
</div>