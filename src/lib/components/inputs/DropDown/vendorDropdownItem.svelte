<script>
   import { getVendorLogo } from "$lib/utils/GlobalUtilityFunction";
   import CheckBox from '$lib/components/buttons/checkBox.svelte';
   import CheckIcon from '$lib/components/icons/common/checkIcon.svelte';

    let { vendor, onclick, hasCheckbox = false, isSelected = false } = $props();
</script>

<button
    type="button"
    onclick={(e) => {
        if (hasCheckbox) e.stopPropagation();
        onclick(e);
    }}
    class="group flex w-full items-center gap-x-3 rounded-lg py-2 px-2 text-left transition-colors {hasCheckbox ? '' : 'hover:bg-[#F3F0FF]'}"
>
    {#if hasCheckbox}
        <CheckBox isChecked={isSelected} />
    {/if}

    <div class="flex items-center ">
        <img
            src={vendor.logoUrl || getVendorLogo(vendor.label)}
            alt={vendor.label}
            class="h-full w-full object-contain"
        />
    </div>

    <div class="flex flex-1 flex-col min-w-0">
        <span class="text-sm text-[#262626]">
            {vendor.label}
        </span>

        {#if vendor.label !== 'Cash Sale Vendor'}
            <span class="text-sm text-[#8C8D8F]">
                {vendor.areaLabel || `ID: ${vendor.value.toUpperCase()}`}
            </span>
        {/if}
    </div>

    {#if !hasCheckbox && isSelected}
        <CheckIcon size={20} />
    {/if}
</button>