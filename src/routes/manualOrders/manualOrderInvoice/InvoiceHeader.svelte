<script>
    import HeaderButton from "$lib/components/buttons/headerButton.svelte";
    import StatusPill from '$lib/components/pill/statusPill.svelte';
    import ArrowBack from "$lib/components/buttons/arrowBack.svelte";
    import DotSeparatorIcon from '$lib/components/icons/orders/dotSeparatorIcon.svelte';

    let {
        id = '123456',
        onBack,
        actions,
        tools,
        status,
        date = null,
        time = null,
        hideSeparator = false,
        forceSeparator = false,
        isVendorInvoicesDrawer = false,
        creditNoteType = null
    } = $props();

    const getMappedStatus = (type) => {
        if (!type) return null;
        if (type === 'Return Items' || type === 'Return') return 'Return';
        if (type === 'Crate Collection' || type === 'crateCollection') return 'crateCollection';
        return null;
    };
    let mappedStatus = $derived(getMappedStatus(creditNoteType));
</script>

<header class="flex flex-col w-full gap-4">
    <div class="flex items-center justify-between w-full">
        
        <div class="flex items-center gap-4">
          {#if !isVendorInvoicesDrawer}   
            <ArrowBack handleBack={onBack} />
          {/if}
            <h1 class="text-[#262626] text-xl font-medium">
                {id}
            </h1>
        </div>
 
        <div class="flex items-center h-10">
            {#if mappedStatus}
                <div class="flex items-center">
                    <StatusPill status={mappedStatus} />
                </div>
            {:else if status}
                <div class="flex items-center">
                    {@render status()}
                </div>
            {/if}

            {#if (mappedStatus || status) && (date || tools || actions)}
                <div class="mx-4 h-6 w-px bg-gray-200 rounded-full" role="separator"></div>
            {/if}

            {#if date}
                <div class="flex items-center gap-1.5">
                    <span class="text-base text-[#8C8D8F]">{date}</span>
                    {#if time}
                        <DotSeparatorIcon size={4} />
                        <span class="text-base text-[#8C8D8F]">{time}</span>
                    {/if}
                </div>
            {/if}

            {#if date && (tools || actions)}
                <div class="mx-4 w-px h-6 rounded bg-[#E3E3E5]" role="separator"></div>
            {/if}

            {#if tools}
                <div class="flex items-center gap-3">
                    {@render tools()}
                </div>
            {/if}

            {#if (tools && actions && !hideSeparator) || forceSeparator}
                <div class="mx-4 h-6 w-px bg-gray-200 rounded-full" role="separator"></div>
            {/if}

            {#if actions}
                <div class="flex items-center gap-3">
                    {@render actions()}
                </div>
            {/if}
        </div>
    </div>

    <div class="h-px bg-[#EDEDED] w-[calc(100%+2rem)] -ml-4"></div>
</header>