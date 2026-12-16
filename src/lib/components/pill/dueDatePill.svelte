<script>
    // Red while overdue, blue while still due.
    let { label, isOverdue = false } = $props();
</script>

<span
    class="whitespace-nowrap rounded-[4px] px-2 py-1 text-sm {isOverdue
        ? 'bg-[#FEE2E0] text-[#E72D2D]'
        : 'bg-[#E5E7FF] text-[#3341C9]'}"
>
    {label}
</span>
