<script>
    import { fade, scale } from "svelte/transition";
    import DeleteReturnIcon from "$lib/components/icons/common/deleteReturnIcon.svelte";
    import DeleteTrashIcon from "$lib/components/icons/common/deleteTrashIcon.svelte";
    import SpinnerIcon from "$lib/components/icons/common/spinnerIcon.svelte";

    let { 
        handleCancel, 
        handleDelete, 
        loading,
        title = "Delete Attachment",
        description = "Are you sure you want to delete this attachment?<br />This action cannot be undone.",
        deleteButtonText="Yes, Delete",
        cancelText = "No, Cancel",
        variant = "delete"
    } = $props();
</script>

<div
    transition:fade={{ duration: 200 }}
    class="modal-overlay fixed inset-0 z-110 flex"
>
    <div
        transition:scale={{ duration: 400, start: 0.98 }}
        class="mx-auto my-auto mt-[120px] flex w-[400px] flex-col items-center rounded-xl bg-[#FFFFFF] p-6 shadow-[0px_8px_8px_-4px_rgba(16,24,40,0.08),0px_20px_24px_-4px_rgba(16,24,40,0.14)]"
    >
        <div class="flex items-center justify-center rounded-full bg-[#FEE2E0] p-3">
            {#if variant === 'return'}
                <DeleteReturnIcon />
            {:else}
                <DeleteTrashIcon />
            {/if}
        </div>

        <div class="mt-4 flex flex-col items-center gap-2">
            <div class="text-center text-lg font-medium text-[#262626]">
                {title}
            </div>
            
            <div class="text-center text-base text-[#8C8D8F]">
                {@html description}
            </div>
        </div>

        <div class="mt-6 flex w-full justify-center gap-4">
            <button
                class="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#CACACC] bg-white px-4 py-2.5 text-sm font-medium text-[#262626] transition-colors hover:bg-gray-50 {variant === 'return' ? 'flex-1' : 'w-[170px] min-w-[100px]'}"
                onclick={handleCancel}
            >
                {cancelText}
            </button>
            
            <button
                class="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#E72D2D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#CC2828] disabled:opacity-70"
                onclick={handleDelete}
                disabled={loading}
            >
                {#if loading}
                    <SpinnerIcon />
                {:else}
                    {deleteButtonText}
                {/if}
            </button>
        </div>
    </div>
</div>