<script>
    import { fly } from 'svelte/transition';
    import EmptyState from '../tables/emptyState.svelte';
    import CloseCross from '$lib/components/buttons/closeCross.svelte';
    import CreatedIcon from '$lib/components/icons/orders/createdIcon.svelte';
    import LineIcon from '$lib/components/icons/orders/lineIcon.svelte';
    import TickTruckIcon from '$lib/components/icons/orders/tickTruckIcon.svelte';
    import MoneyIcon from '$lib/components/icons/orders/moneyIcon.svelte';
    import CheckIcon from '$lib/components/icons/orders/checkIcon.svelte';

    let { orderData, onClose } = $props();

    let historyItems = $derived.by(() => {
        let raw = orderData?.orderHistory || orderData?._raw?.orderhistory || [];
        if (typeof raw === 'string') {
            try { raw = JSON.parse(raw); } catch { raw = []; }
        }

        if (!Array.isArray(raw) || raw.length === 0) {
            if (orderData?.createdBy || orderData?._raw?.createdbyname) {
                const createdAt = orderData?._raw?.createdat || orderData?.createdAt;
                const createdDate = createdAt
                    ? new Date(createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' })
                    : '-';
                return [{
                    status: 'Order Created',
                    type: 'created',
                    date: createdDate,
                    user: orderData?.createdBy || orderData?._raw?.createdbyname || '-'
                }];
            }
            return [];
        }

        const VISIBLE_STATUSES = new Set([
            'Order Created',
            'Delivery Pending',
            'Delivery Scheduled',
            'Partially Paid',
            'Paid'
        ]);

        raw = raw.filter(entry => entry.status !== 'Order Edited');

        return raw.map(entry => {
            const dateObj = new Date(entry.date);
            const formattedDate = !isNaN(dateObj.getTime())
                ? dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' })
                : entry.date || '-';

            return {
                status: entry.status || '-',
                type: entry.type || 'created',
                date: formattedDate,
                user: entry.user || '-'
            };
        });
    });

    function getIconComponent(type) {
        switch (type) {
            case 'created': return CreatedIcon;
            case 'pending': return CreatedIcon;
            case 'scheduled': return TickTruckIcon;
            case 'delivered': return TickTruckIcon;
            case 'payment': return MoneyIcon;
            case 'paid': return CheckIcon;
            default: return CreatedIcon;
        }
    }
</script>

<div class="flex flex-col h-full bg-(--Grey-25) shadow-xl">
    
    <div class="flex items-center justify-between p-4 bg-white shadow-[0_2px_8px_0_rgba(0,0,0,0.04)] z-10 relative shrink-0">
        <h2 class="text-(--Font-Primary) text-xl font-medium">
            Order History
        </h2>
        <CloseCross closeForm={onClose} />
    </div>

    <div class="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        
        {#if historyItems.length > 0}
            <div class="flex flex-col p-4 bg-white rounded-xl border border-(--Grey-50)">
                
                {#each historyItems as item, index}
                    {@const IconComponent = getIconComponent(item.type)}
                    <div class="flex gap-2 items-start self-stretch relative min-h-[78px]" in:fly={{ y: 10, duration: 300, delay: index * 50 }}>

                        <div class="flex flex-col items-center shrink-0 relative">
                            <div class="flex p-1.5 justify-center items-center rounded-full border border-(--Grey-100) z-10">
                                <IconComponent />
                            </div>

                            {#if index !== historyItems.length - 1}
                                <div class="absolute top-7 left-1/2 -translate-x-1/2 z-0">
                                    <LineIcon />
                                </div>
                            {/if}
                        </div>

                        <div class="flex flex-col">
                            <span class="text-(--Font-Primary) text-base font-medium leading-tight mb-1">
                                {item.status}
                            </span>
                            
                            <div class="flex items-center flex-wrap gap-1">
                                <span class="text-(--Font-Secondary) text-base">
                                    On {item.date} by
                                </span>
                                <span class="text-(--Font-Primary) text-base">
                                    {item.user}
                                </span>
                            </div>
                        </div>
                    </div>
                {/each}

            </div>
        {:else}
            <div class="flex flex-col p-4 bg-white rounded-xl border border-(--Grey-50)">
                <div class="min-h-73 flex items-center justify-center p-4">
                    <EmptyState
                        image="/emptyDrawer.svg" 
                        title="No history yet"
                        subtitle="Once this order's status changes, <br> the history will appear here."
                    />
                </div>
            </div>
        {/if}
    </div>
</div>