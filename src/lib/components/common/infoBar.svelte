<script>
    import InfoIcon from '$lib/components/icons/common/infoIcon.svelte';

    let {
        infoText = `Any changes you make to the item details <br/>
                    will apply only to new orders. Existing <br/>
                    orders will retain the previous data.`,
        widthClass = 'w-80',
        bgClass = 'bg-white'
    } = $props();
</script>

<div
    class={`flex ${widthClass} p-2 items-start gap-2 rounded-lg border border-[#E3E3E5] ${bgClass} text-left`}
>
    <div class="shrink-0 mt-1">
        <InfoIcon size={15} />
    </div>

    <div class="text-sm font-medium text-[#8C8D8F]">
        {@html infoText}
    </div>
</div>
