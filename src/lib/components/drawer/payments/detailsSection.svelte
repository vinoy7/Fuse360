<script>
    let {
        title = '',
        children,
        nested = false,
        class: className = ''
    } = $props();
</script>

<div class="flex flex-col w-full {className}">
    {#if title}
        <h3 class="text-[#262626] font-medium mb-2 px-2.5">{title}</h3>
    {/if}

    <div
        class="flex flex-col p-4 gap-4 items-start self-stretch {nested ? 'rounded-2xl ' : 'rounded-xl'} border border-[#F4F4F5] bg-white"
    >
        {@render children?.()}
    </div>
</div>
