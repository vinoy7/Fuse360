<script>
	import CloseCross from '../buttons/closeCross.svelte';
	import EmailContactIcon from '$lib/components/icons/common/emailContactIcon.svelte';
	import CallContactIcon from '$lib/components/icons/common/callContactIcon.svelte';

	let {
		heading = 'Deactivate Team Member',
		subHeading = 'Contact Support',
		infoText = 'Please contact our Support team to deactivate this team member.',
		handleClose
	} = $props();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->

<div class="flex w-[431px] flex-col overflow-hidden rounded-2xl">
	<div
		class="relative flex h-[60px] items-center justify-between bg-[#FFFFFF] px-4 py-3 shadow-[0px_2px_8px_0px_#0000000A]
"
	>
		<div class="text-xl font-medium text-[#262626]">
			{heading}
		</div>
		<div class="absolute right-4">
			<CloseCross
				closeForm={() => {
					handleClose();
				}}
			/>
		</div>
	</div>

	<div class="flex flex-col gap-4 bg-[#F4F4F5] p-4">
		<!-- contact support -->
		<div class="flex flex-col gap-1 rounded-2xl bg-[#FFFFFF] p-4">
			<div class="text-base font-medium text-[#262626]">
				{subHeading}
			</div>
			<div class="text-base font-normal text-[#8C8D8F]">
				{@html infoText}
			</div>
		</div>

		<!-- email and contact -->
		<div class="flex gap-4">
			<!-- email -->
			<div class="flex w-full flex-col items-center gap-4 rounded-xl bg-[#FFFFFF] p-4">
				<div>
					<EmailContactIcon />
				</div>
				<div class="flex flex-col items-center gap-1">
					<div class="text-base font-normal text-[#262626]">Email Us</div>
					<div class="cursor-pointer text-sm font-medium text-[#0A84FF] hover:text-[#3341C9]">
						<a href="mailto:help@fusepay.app">help@fusepay.app</a>
					</div>
				</div>
			</div>
			<!-- contact -->
			<div class="flex w-full flex-col items-center gap-4 rounded-xl bg-[#FFFFFF] p-4">
				<div>
					<CallContactIcon />
				</div>
				<div class="flex flex-col items-center gap-1">
					<div class="text-base font-normal text-[#262626]">Call Us</div>
					<div class=" text-sm font-medium text-[#8C8D8F]">+248 2572311</div>
				</div>
			</div>
		</div>
	</div>
</div>
