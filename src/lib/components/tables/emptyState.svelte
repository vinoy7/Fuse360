<script>
  import DefaultIcon from '$lib/components/icons/common/emptyStateDefaultIcon.svelte';

  let {
    title = "No Inventory yet",
    subtitle = "Once an Inventory is added,<br>it will appear here.",
    image = null,
    icon = null,
    maxWidth = "343px",
    // Vertical padding; compact containers (e.g. dashboard cards) pass less.
    paddingClass = "py-16"
  } = $props();
</script>

<div class="flex h-full items-center justify-center {paddingClass}">
  <div class="flex w-full flex-col items-center justify-center gap-4 px-4" style="max-width: {maxWidth}">

    <div class="flex ">
      {#if icon}
        {@render icon()}
      {:else if image}
        <img src={image} alt="icon" class="h-14 w-14 object-contain" />
      {:else}
      <div class=" items-center justify-center rounded-full bg-[#EDE8FF] p-3">
        <DefaultIcon class="h-8 w-8" />
        </div>
      {/if}

    </div>

    <div class="flex flex-col items-center justify-center gap-1">
      <p class="text-center text-lg font-medium text-[#262626]">
        {title}
      </p>
      <p class="text-center text-balance text-[#8C8D8F]">
        {@html subtitle}
      </p>
    </div>

  </div>
</div>
