<script>
	let {
		id = null,
		handleButtonClick,
		buttonType = '',
		generating = true,
		skeletonWidth = '100px',
		skeletonHeight = '40px',
		buttonDisabled = false,
		buttonActionDisabled = false,
		buttonWidth = 'auto',
		buttonHeight = '',
		buttonTitle = 'Settle Payment',
		buttonTitleSize = '14px',
		buttonBorderRadius = '8px',
		buttonPaddingX = '12px',
		buttonPaddingY = '8px',
		showSpinner = false,
		icon = null
	} = $props();
</script>

{#if buttonType == 'secondary'}
	<button
		{id}
		disabled={buttonActionDisabled}
		style="width: {buttonWidth}; min-width: 100px; border-radius:{buttonBorderRadius}; height:{buttonHeight}; font-size: {buttonTitleSize}; padding: {buttonPaddingY} {buttonPaddingX};"
		class={`text-sm flex items-center justify-center gap-2 border border-[#623CEA] cursor-pointer whitespace-nowrap duration-200 outline outline-2 outline-offset-0 outline-transparent focus-visible:outline-[#D7CCFF] ${buttonDisabled ? ' border-[#D7CCFF] text-[#D7CCFF] ' : 'bg-[#FFF] hover:bg-[#F3F0FF] '} text-[#623CEA]`}
		onclick={handleButtonClick}
	>
		{#if showSpinner}
			<svg
				class="mx-auto size-6 animate-spin"
				viewBox="0 0 24 24"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M24 12C24 18.6274 18.6274 24 12 24C5.37258 24 0 18.6274 0 12C0 5.37258 5.37258 0 12 0C18.6274 0 24 5.37258 24 12ZM2.4 12C2.4 17.3019 6.69807 21.6 12 21.6C17.3019 21.6 21.6 17.3019 21.6 12C21.6 6.69807 17.3019 2.4 12 2.4C6.69807 2.4 2.4 6.69807 2.4 12Z"
					fill="#F3F0FF"
				/>
				<path
					d="M12 0C10.0266 -2.35327e-08 8.08363 0.486685 6.34324 1.41694C4.60285 2.3472 3.11873 3.69233 2.02236 5.33316C0.925996 6.97399 0.251212 8.85988 0.0577833 10.8238C-0.135645 12.7877 0.158254 14.769 0.913445 16.5922C1.66864 18.4154 2.86181 20.0242 4.38728 21.2761C5.91275 22.528 7.72342 23.3844 9.65892 23.7694C11.5944 24.1544 13.595 24.0561 15.4834 23.4833C17.3719 22.9104 19.0899 21.8807 20.4853 20.4853L18.7882 18.7882C17.6719 19.9046 16.2975 20.7283 14.7867 21.1866C13.276 21.6449 11.6755 21.7235 10.1271 21.4155C8.57874 21.1075 7.1302 20.4224 5.90982 19.4209C4.68945 18.4194 3.73491 17.1323 3.13076 15.6738C2.5266 14.2152 2.29148 12.6302 2.44623 11.059C2.60097 9.48791 3.1408 7.97919 4.01789 6.66653C4.89499 5.35386 6.08228 4.27776 7.47459 3.53356C8.86691 2.78935 10.4213 2.4 12 2.4V0Z"
					fill="#623CEA"
				/>
			</svg>
		{:else}
			{@render icon?.()}
			{buttonTitle}
		{/if}
	</button>
{:else if buttonType === 'ternary'}
	<button
		{id}
		disabled={buttonActionDisabled}
		onclick={handleButtonClick}
		style="height:{buttonHeight}; {buttonWidth !== 'auto' ? `width:${buttonWidth};` : ''}"
		class={`
        flex w-[170px] min-w-25 items-center
        justify-center gap-2
        rounded-lg border
        px-4
        py-2.5
		cursor-pointer
        text-sm font-medium
        transition-colors duration-200
        focus:outline-none
        ${
					buttonActionDisabled
						? 'border-[#E3E3E5] bg-white text-[#C1C1C3]'
						: 'border-[#CACACC] bg-white text-[#262626] hover:bg-[#F9FAFB] focus:shadow-[0_0_0_2px_#EDEDED]'
				}
    `}
	>
		{#if showSpinner}
			<svg
				class="size-5 animate-spin"
				viewBox="0 0 24 24"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M24 12C24 18.6274 18.6274 24 12 24C5.37258 24 0 18.6274 0 12C0 5.37258 5.37258 0 12 0C18.6274 0 24 5.37258 24 12Z"
					fill="#EDEDED"
				/>
				<path
					d="M12 0C8.686 0 5.676 1.343 3.515 3.515C1.343 5.676 0 8.686 0 12H2.4C2.4 9.33 3.47 6.92 5.35 5.04C7.23 3.16 9.63 2.4 12 2.4V0Z"
					fill="#262626"
				/>
			</svg>
		{:else}
			{buttonTitle}
		{/if}
	</button>
{:else if buttonType === 'tertiary'}
	<button
		{id}
		disabled={buttonActionDisabled}
		onclick={handleButtonClick}
		style={buttonHeight ? `height:${buttonHeight}; padding:${buttonPaddingY} ${buttonPaddingX};` : ''}
		class="flex items-center justify-center gap-2 rounded-md px-1 py-0.5 text-sm font-medium transition-colors duration-200 {buttonDisabled
			? 'cursor-not-allowed text-[#D7CCFF]'
			: 'cursor-pointer text-(--Interactive-Default) hover:bg-[#F3F0FF] hover:text-(--Interactive-Hover-Dark)'}"
	>
		{buttonTitle}
	</button>
{:else}
	<button
		{id}
		disabled={buttonActionDisabled}
		style="width: {buttonWidth}; min-width: 100px; border-radius:{buttonBorderRadius}; height:{buttonHeight}; font-size: {buttonTitleSize}; padding: {buttonPaddingY} {buttonPaddingX};"
		class={`text-sm flex items-center justify-center relative duration-200 cursor-pointer outline outline-2 outline-offset-0 outline-transparent focus-visible:outline-[#D7CCFF] ${showSpinner ? 'bg-[#C0AEFF]' : buttonDisabled ? ' bg-[#D7CCFF]' : 'bg-[#623CEA] hover:bg-[#4E30BB]'} text-white`}
		onclick={handleButtonClick}
	>
		{#if showSpinner}
			<svg
				class="mx-auto size-6 animate-spin"
				viewBox="0 0 24 24"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M24 12C24 18.6274 18.6274 24 12 24C5.37258 24 0 18.6274 0 12C0 5.37258 5.37258 0 12 0C18.6274 0 24 5.37258 24 12ZM2.4 12C2.4 17.3019 6.69807 21.6 12 21.6C17.3019 21.6 21.6 17.3019 21.6 12C21.6 6.69807 17.3019 2.4 12 2.4C6.69807 2.4 2.4 6.69807 2.4 12Z"
					fill="#F3F0FF"
				/>
				<path
					d="M12 0C10.0266 -2.35327e-08 8.08363 0.486685 6.34324 1.41694C4.60285 2.3472 3.11873 3.69233 2.02236 5.33316C0.925996 6.97399 0.251212 8.85988 0.0577833 10.8238C-0.135645 12.7877 0.158254 14.769 0.913445 16.5922C1.66864 18.4154 2.86181 20.0242 4.38728 21.2761C5.91275 22.528 7.72342 23.3844 9.65892 23.7694C11.5944 24.1544 13.595 24.0561 15.4834 23.4833C17.3719 22.9104 19.0899 21.8807 20.4853 20.4853L18.7882 18.7882C17.6719 19.9046 16.2975 20.7283 14.7867 21.1866C13.276 21.6449 11.6755 21.7235 10.1271 21.4155C8.57874 21.1075 7.1302 20.4224 5.90982 19.4209C4.68945 18.4194 3.73491 17.1323 3.13076 15.6738C2.5266 14.2152 2.29148 12.6302 2.44623 11.059C2.60097 9.48791 3.1408 7.97919 4.01789 6.66653C4.89499 5.35386 6.08228 4.27776 7.47459 3.53356C8.86691 2.78935 10.4213 2.4 12 2.4V0Z"
					fill="#623CEA"
				/>
			</svg>
		{:else}
			{buttonTitle}
		{/if}
	</button>
{/if}
