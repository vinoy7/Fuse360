<script>
  let {
    status = 'paid',
    width = null,
    height = '32px',
    padding = '6px 12px 6px 8px',
    justify = 'center'
  } = $props();
  const paymentStatus = $derived(status ? status.toLowerCase() : 'unpaid');

  const details = $derived.by(() => {
    switch (paymentStatus) {
      case 'paid':
        return { text: 'Paid', color: '#0E8F53' };
      case 'partially paid':
        return { text: 'Partially Paid', color: '#E07509' };
      case 'not applicable':
        return { text: 'Not Applicable', color: '#8C8D8F' };
      default:
        return { text: 'Unpaid', color: '#8C8D8F' };
    }
  });
</script>

<div
  class="inline-flex items-center gap-1.5 rounded-full border border-[#D4D4D6] bg-white whitespace-nowrap"
  style="height: {height}; padding: {padding}; justify-content: {justify}; {width ? `width: ${width};` : ''}"
>
  {#if  paymentStatus === 'paid'}
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M14.6673 8.00065C14.6673 4.31875 11.6825 1.33398 8.00065 1.33398C4.31875 1.33398 1.33398 4.31875 1.33398 8.00065C1.33398 11.6825 4.31875 14.6673 8.00065 14.6673C11.6825 14.6673 14.6673 11.6825 14.6673 8.00065Z" fill="#0E8F53"/>
      <path d="M14.6654 8.00065C14.6654 4.31875 11.6806 1.33398 7.9987 1.33398C4.3168 1.33398 1.33203 4.31875 1.33203 8.00065C1.33203 11.6825 4.3168 14.6673 7.9987 14.6673C11.6806 14.6673 14.6654 11.6825 14.6654 8.00065Z" stroke="#0E8F53"/>
      <path d="M5.33398 8.33333L7.00065 10L10.6673 6" stroke="white" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>

  {:else if  paymentStatus === 'partially paid'}

    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M7.89844 1.5C9.62235 1.5 11.2756 2.18482 12.4946 3.40381C13.7136 4.62279 14.3984 6.27609 14.3984 8C14.3984 9.72391 13.7136 11.3772 12.4946 12.5962C11.2756 13.8152 9.62234 14.5 7.89844 14.5L7.89844 8L7.89844 1.5Z" fill="#E07509"/>
      <path d="M7.9987 14.6673C11.6806 14.6673 14.6654 11.6825 14.6654 8.00065C14.6654 4.31875 11.6806 1.33398 7.9987 1.33398C4.3168 1.33398 1.33203 4.31875 1.33203 8.00065C1.33203 11.6825 4.3168 14.6673 7.9987 14.6673Z" stroke="#E07509" stroke-linejoin="round"/>
    </svg>

  {:else if paymentStatus === 'not applicable'}

    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4.7001 8.70156L6.7001 6.70156M6.7001 6.70156L8.7001 4.70156M6.7001 6.70156L4.7001 4.70156M6.7001 6.70156L8.7001 8.70156M6.7001 12.8016C5.08228 12.8016 3.53072 12.1589 2.38675 11.0149C1.24277 9.87094 0.600098 8.31938 0.600098 6.70156C0.600098 5.08374 1.24277 3.53218 2.38675 2.38821C3.53072 1.24424 5.08228 0.601563 6.7001 0.601562C8.31792 0.601563 9.86948 1.24424 11.0134 2.38821C12.1574 3.53218 12.8001 5.08374 12.8001 6.70156C12.8001 8.31938 12.1574 9.87094 11.0134 11.0149C9.86948 12.1589 8.31792 12.8016 6.7001 12.8016Z" stroke="#939596" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>

  {:else}

    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M9.33398 1.46734C8.90318 1.37989 8.45725 1.33398 8.00065 1.33398C7.54405 1.33398 7.09812 1.37989 6.66732 1.46734M14.534 6.66732C14.6214 7.09812 14.6673 7.54405 14.6673 8.00065C14.6673 8.45725 14.6214 8.90318 14.534 9.33398M9.33398 14.534C8.90318 14.6214 8.45725 14.6673 8.00065 14.6673C7.54405 14.6673 7.09812 14.6214 6.66732 14.534M1.46734 9.33398C1.37989 8.90318 1.33398 8.45725 1.33398 8.00065C1.33398 7.54405 1.37989 7.09812 1.46734 6.66732M11.6673 2.432C12.4228 2.93044 13.0709 3.5785 13.5693 4.33398M13.5693 11.6673C13.0709 12.4228 12.4228 13.0709 11.6673 13.5693M4.33398 13.5693C3.5785 13.0709 2.93044 12.4228 2.432 11.6673M2.432 4.33398C2.93044 3.5785 3.5785 2.93044 4.33398 2.432" stroke="#A4A4A6" stroke-width="1.33333" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  {/if}

  <span class="text-sm font-medium" style="color: {details.color}">
    {details.text}
  </span>
</div>
