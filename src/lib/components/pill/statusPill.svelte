<script>
    // `label` replaces the status's display text while keeping its colours
    // (e.g. 'Active, ends in 8 days').
    let { status, label = null } = $props();

    const statusStyles = {
        Active: 'bg-[#DCFADD] text-[#0E8F53]',
        Invited: 'bg-[#E5E7FF] text-[#3341C9]',
        Deactivated: 'bg-[#F4F4F5] text-[#8C8D8F]',
        Return: 'bg-[#FFFFFF] text-[#E07509]',
        crateCollection: 'bg-[#FFFFFF] text-[#3341C9]',
        INTERNAL: 'bg-[#FFFFFF] text-[#3341C9]',
        EXTERNAL: 'bg-[#FFFFFF] text-[#E07509]',
        Returned: 'bg-[#FEE2E0] text-[#E72D2D]',
        // Cheque lifecycle: Pending Deposit -> Cleared, or Returned.
        'Pending Deposit': 'bg-[#FFF3E0] text-[#E07509]',
        Cleared: 'bg-[#DCFADD] text-[#0E8F53]',
        // A retracted credit note — same red treatment as a returned cheque.
        Cancelled: 'bg-[#FEE2E0] text-[#E72D2D]',
        Received: 'bg-[#DCFADD] text-[#0E8F53]',
        Paid: 'bg-[#DCFADD] text-[#0E8F53]',
        // A cash sale whose payment was taken, as opposed to one created with
        // payment skipped (Unpaid).
        Completed: 'bg-[#DCFADD] text-[#0E8F53]',
        // A cash credit-note refund — money out rather than in, so it reads
        // blue rather than green.
        Refund: 'bg-[#E5E7FF] text-[#3341C9]',
        Reversed: 'bg-[#FFF3E0] text-[#E07509]',
        Unpaid: 'bg-[#F4F4F5] text-[#8C8D8F]',
        // Temporary credit limit lifecycle: Scheduled → Active → Ended, or Deleted.
        Scheduled: 'bg-[#E5E7FF] text-[#3341C9]',
        Ended: 'bg-[#F4F4F5] text-[#8C8D8F]',
        Deleted: 'bg-[#FEE2E0] text-[#E72D2D]'
    };

    const displayLabels = {
        crateCollection: 'Crate Collection',
        Return: 'Return',
        Active: 'Active',
        Invited: 'Invited',
        Deactivated: 'Deactivated',
        Returned: 'Returned',
        Cancelled: 'Cancelled',
        Received: 'Received',
        Paid: 'Paid',
        Completed: 'Completed',
        Refund: 'Refund',
        Reversed: 'Reversed',
        Unpaid: 'Unpaid',
        Scheduled: 'Scheduled',
        Ended: 'Ended',
        Deleted: 'Deleted',
        INTERNAL: 'Internal',
        EXTERNAL: 'External'
    };

    const OUTLINED_STATUSES = ['Return', 'crateCollection', 'INTERNAL', 'EXTERNAL'];
</script>

{#if OUTLINED_STATUSES.includes(status)}
    <span class="flex justify-center items-center gap-1.5 rounded-[100px] border border-[#D4D4D6] px-3 py-1.5 text-sm font-medium {statusStyles[status]}">
        {label ?? displayLabels[status] ?? status}
    </span>
{:else}
    <span class="whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium {statusStyles[status] ?? 'bg-gray-100 text-gray-600'}">
        {label ?? displayLabels[status] ?? status}
    </span>
{/if}