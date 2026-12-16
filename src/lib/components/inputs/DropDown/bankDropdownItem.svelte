<script>
    let { bank, onclick } = $props();
</script>

<button
    type="button"
    {onclick}
    class="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-[#F3F0FF]"
>
    <div class="w-10 h-10 shrink-0 flex items-center justify-center rounded-full border border-[#E5E5E6] bg-white overflow-hidden">
        {#if bank.icon}
            <img src={bank.icon} alt={bank.name} class="w-full h-full object-contain" />
        {:else}
            <div class="w-full h-full bg-[#F4F4F5] flex items-center justify-center text-[#8C8D8F]">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
                    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
                </svg>
            </div>
        {/if}
    </div>

    <span class="text-[#262626] font-normal text-sm truncate">
        {bank.name}
    </span>
</button>