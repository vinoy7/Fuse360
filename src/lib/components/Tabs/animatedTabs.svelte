<script>
    import { onMount } from "svelte";
    import { crossfade, fade } from "svelte/transition";

    const [send, receive] = crossfade({
        duration: (d) => Math.sqrt(d * 200),
        fallback: fade
    });

    let { 
        tabs = [],
        handleTabSwitch = () => {},
        tabStatus = [], 
        selectedTab = $bindable(""),
        // Fixed width, fitting the longest section tab ("Purchase Order"), so
        // tabs line up across pages. Pass "flex-1" to stretch to the container.
        tabClass = "w-[126px]"
    } = $props();

    let tabRefs = $state([]);
    let isUsingKeyboard = $state(false);

    let validTabs = $derived.by(() => {
        if (!Array.isArray(tabs)) {
            console.error('Only an array of strings is allowed for the "tabs" prop.');
            return [];
        }

        let newValidTabs = [];
        for (let tab of tabs) {
            if (typeof tab === "string" && tab.trim().length > 0) {
                if (!newValidTabs.includes(tab.trim())) {
                    newValidTabs.push(tab.trim());
                } else {
                    console.error("Duplicate tabs are not allowed. Skipping duplicate tab.");
                }
            } else {
                console.error('Only strings are allowed in the "tabs" array. Skipping invalid tab.');
            }
        }
        return newValidTabs;
    });
    $effect(() => {
        if (validTabs.length > 0 && !selectedTab) {
            selectedTab = validTabs[0];
        }
    });

    $effect(() => {
        tabRefs = new Array(validTabs.length).fill(null);
    });

    function handleTabChange(tab) {
        selectedTab = tab;
        handleTabSwitch(tab);
    }

    // Handle keyboard navigation
    function handleKeyDown(e, tab, index) {
        isUsingKeyboard = true;

        switch (e.key) {
            case "Enter":
            case " ":
                e.preventDefault();
                handleTabChange(tab);
                break;
            case "ArrowRight":
            case "ArrowDown":
                e.preventDefault();
                const nextIndex = (index + 1) % validTabs.length;
                tabRefs[nextIndex]?.focus();
                break;
            case "ArrowLeft":
            case "ArrowUp":
                e.preventDefault();
                const prevIndex = (index - 1 + validTabs.length) % validTabs.length;
                tabRefs[prevIndex]?.focus();
                break;
            case "Home":
                e.preventDefault();
                tabRefs[0]?.focus();
                break;
            case "End":
                e.preventDefault();
                tabRefs[validTabs.length - 1]?.focus();
                break;
        }
    }

    // Reset keyboard state when using mouse
    function handleMouseDown() {
        isUsingKeyboard = false;
    }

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

<div
    role="tablist"
    aria-label="Tabs"
    class="flex w-full flex-row items-center justify-start gap-2 rounded-lg bg-[#F4F4F5] p-1"
>
    {#if validTabs.length > 0}
        {#each validTabs as tab, i (tab)}
            <button
                type="button"
                role="tab"
                id={`tab-${i}`}
                aria-selected={tab === selectedTab}
                aria-controls={`panel-${i}`}
                tabindex={tab === selectedTab ? 0 : -1}
                class={`relative flex h-8 ${tabClass} transform cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md
                    border-none bg-transparent px-3 py-1.5 text-sm font-medium outline-none transition-colors duration-200 ease-out ${tab === selectedTab ? "text-[#262626]" : "text-[#8C8D8F] hover:text-[#262626]"} ${isUsingKeyboard ? "focus:shadow-[0px_0px_0px_2px_#623CEA33] focus:outline-none" : "focus:ring-0"}`}
                onclick={() => {
                    handleTabChange(tab);
                }}
                onkeydown={(e) => handleKeyDown(e, tab, i)}
                onmousedown={handleMouseDown}
                bind:this={tabRefs[i]}
            >
				<!-- Background highlight - positioned behind content -->
                {#if selectedTab === tab}
                    <div
                        in:receive={{ key: "tab-highlight" }}
                        out:send={{ key: "tab-highlight" }}
                        class="absolute inset-0 rounded-md bg-[#FFFFFF] shadow-[0px_1px_2px_0px_rgba(16,24,40,0.06),0px_1px_3px_0px_rgba(16,24,40,0.1)]"
                    ></div>
                {/if}

				<!-- Content container with relative positioning -->
                <span class="relative z-10 flex items-center justify-center gap-2">
                    <span class="truncate">{tab}</span>
                    {#if tabStatus && tabStatus[i]}
                        <svg
                            class="shrink-0"
                            width="7"
                            height="6"
                            viewBox="0 0 7 6"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <circle cx="3.5" cy="3" r="3" fill="#E72D2D" />
                        </svg>
                    {/if}
                </span>
            </button>
        {/each}
    {:else}
        <p class="text-red-600">[ERROR]: "tabs" prop has issues. View console for more info.</p>
    {/if}
</div>
