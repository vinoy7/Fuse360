<script>
  const {
    disclaimer = 'This receipt is issued by Fusepay Pty. Ltd., a licensed Payment Service Provider under the Central Bank of Seychelles. It serves as confirmation of the payment recorded and does not constitute proof of settlement between the parties involved. This receipt does not include any fees charged by Fusepay. For a full breakdown of charges and transaction history, please refer to the Fusepay mobile app or web app.',
    showSignature = true,
    businessSignatureLabel = 'Business Signature',
    customerSignatureLabel = "Customer's Signature",
    isReport = false,
    generatedDateText = 'This report was electronically generated on Jan 12, 2026 at 12:34 PM',
    minimalFooter = false,
    showMinimalSignature = false,
    senderSignatureLabel = "Sender's Signature",
    receiverSignatureLabel = "Receiver's Signature",
    bankTransfer = null,
  } = $props();
</script>

<div class="w-full text-xs font-normal" style="color: #262626">

    {#if bankTransfer}
      <div class="flex flex-col gap-1">
        <p class="text-sm font-semibold">Bank Transfer Instructions</p>
        <p>Beneficiary: {bankTransfer.beneficiary}</p>
        <p>Bank: {bankTransfer.bank}</p>
        <p>SCR A/c Number: {bankTransfer.account}</p>
      </div>
    {:else if minimalFooter}
      {#if showMinimalSignature}
        <div class="flex items-end justify-between">
          <p class="text-xs text-black">{generatedDateText}</p>
          <div class="flex items-end gap-2">
            <span>{senderSignatureLabel}:</span>
            <span class="w-40 border-b border-dotted border-gray-500"></span>
          </div>
          <div class="flex items-end gap-2">
            <span>{receiverSignatureLabel}:</span>
            <span class="w-40 border-b border-dotted border-gray-500"></span>
          </div>
        </div>
      {:else}
        <p class="text-xs text-black">
          {generatedDateText}
        </p>
      {/if}
  {:else}
    {#if isReport}
      <p class="mb-4 text-xs text-black">
        {generatedDateText}
      </p>
    {/if}
 <!-- Disclaimer -->
    <p class="leading-relaxed">{disclaimer}</p>

    <!-- Signature -->
    {#if showSignature}
      <div class="mt-10 flex justify-between">
        <div class="flex items-end gap-2">
          <span>{businessSignatureLabel}:</span>
          <span class="w-48 border-b border-dotted border-gray-500"></span>
        </div>

        <div class="flex items-end gap-2">
          <span>{customerSignatureLabel}:</span>
          <span class="w-48 border-b border-dotted border-gray-500"></span>
        </div>
      </div>
    {/if}
  {/if}
  
</div>