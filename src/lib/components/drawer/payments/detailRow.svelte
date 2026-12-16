<script>
    import StatusPill from '$lib/components/pill/statusPill.svelte';

    // One label/value line inside a details card. `status` renders the value as a
    // pill instead of text; `divider` draws the hairline used to group rows.
    let {
        label = '',
        value = null,
        status = null,
        divider = false,
        capitalize = false
    } = $props();
</script>

{#if divider}
    <div class="h-px self-stretch bg-[#EDEDED] rounded-sm"></div>
{:else}
    <!-- items-start so the label stays on the first line when the value wraps.
         The value is capped and breaks mid-word, so an unbroken string cannot
         push past the label. -->
    <div class="flex justify-between items-start self-stretch w-full gap-4">
        <span class="text-[#8C8D8F] whitespace-nowrap">{label}</span>
        {#if status}
            <StatusPill {status} />
        {:else}
            <span
                class="text-[#262626] text-right max-w-[260px] break-words {capitalize
                    ? 'capitalize'
                    : ''}"
            >
                {value ?? '-'}
            </span>
        {/if}
    </div>
{/if}
