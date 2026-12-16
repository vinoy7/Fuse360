<script>
	let { children, title, showTitle = true, headerActions = null } = $props();
</script>

<div class="h-full min-h-0 flex-1 overflow-hidden p-4">
	<!-- Main Card Container -->
	<div
		class=" flex h-full min-h-0 max-w-[1240px] flex-col overflow-hidden rounded-2xl bg-[#FFFFFF] shadow-[0px_0px_6px_0px_rgba(0,0,0,0.04),0px_1px_3px_0px_rgba(0,0,0,0.02)] min-[1440px]:mx-auto"
	>
		<!-- Top Header with Title -->
		{#if showTitle}
			<div
				class="z-10 flex h-16 shrink-0 items-center justify-between bg-[#FFFFFF] px-4 py-3.5 shadow-[0px_1px_3px_0px_rgba(0,0,0,0.06)]"
			>
				<h1 class="text-2xl font-medium  text-[#262626]">{title}</h1>
				{#if headerActions}
					{@render headerActions()}
				{/if}
			</div>
		{/if}
		<div class="h-[calc(100%-64px)] min-h-0 w-full min-w-0 overflow-y-auto p-4">
			{@render children?.()}
		</div>
	</div>
</div>
