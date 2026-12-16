<script>
    import { onMount } from "svelte";

    let { handleBack, ifDisable = false } = $props();

    let isUsingKeyboard = $state(false);

	// Add global event listener to track keyboard/mouse usage
    onMount(() => {
        const handleGlobalMouseDown = () => {
            isUsingKeyboard = false;
        };

        const handleGlobalKeyDown = (e) => {
            if (e.key === "Tab") {
                isUsingKeyboard = true;
            }
        };

        window.addEventListener("mousedown", handleGlobalMouseDown);
        window.addEventListener("keydown", handleGlobalKeyDown);

        return () => {
            window.removeEventListener("mousedown", handleGlobalMouseDown);
            window.removeEventListener("keydown", handleGlobalKeyDown);
        };
    });
</script>

<div class="flex border-b border-[#EDEDED] px-[19px] py-4">
    {#if ifDisable}
		<button aria-label="disabled btn" class="" disabled>
            <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
            >
                <path
                    d="M11.5592 7C9.19288 8.81482 7.06756 10.9349 5.23571 13.3066C5.07857 13.5101 5 13.755 5 14M11.5592 21C9.19288 19.1852 7.06756 17.0651 5.23571 14.6934C5.07857 14.4899 5 14.245 5 14M5 14H23"
                    stroke="#D4D4D6"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        </button>
    {:else}
        <button
            aria-label="Back"
            onclick={handleBack}
            class="group relative rounded-md cursor-pointer outline-none hover:bg-[#F3F0FF] {isUsingKeyboard
                ? 'focus:shadow-[0px_0px_0px_2px_rgba(122,40,255,0.2)]'
                : 'focus:ring-0'}"
        >
            <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
            >
                <path
                    d="M11.5592 7C9.19288 8.81482 7.06756 10.9349 5.23571 13.3066C5.07857 13.5101 5 13.755 5 14M11.5592 21C9.19288 19.1852 7.06756 17.0651 5.23571 14.6934C5.07857 14.4899 5 14.245 5 14M5 14H23"
                    stroke="#262626"
                    class="group-hover:stroke-[#623CEA]"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        </button>
    {/if}
</div>
