<script>
    let {
        width = "100px",
        height = "12.25px",
        borderRadius = "16px"
    } = $props();
</script>

<div 
    style:width={width} 
    style:height={height} 
    style:border-radius={borderRadius}
    class="skeleton-text"
></div>

<style>
    .skeleton-text {
        background: linear-gradient(90deg, #ededed 25%, #f5f5f5 50%, #ededed 75%);
        background-size: 200% 100%;
        animation: shimmer 1.5s infinite linear;
    }

    @keyframes shimmer {
        0% { background-position: 100%; }
        100% { background-position: -100%; }
    }
</style>