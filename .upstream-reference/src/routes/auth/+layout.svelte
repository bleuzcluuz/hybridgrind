<script lang="ts">
	import ChildSafetyBar from "#lib/components/report/ChildSafetyBar.svelte";

	let { children }: { children: import("svelte").Snippet } = $props();
</script>

<main class="flex min-h-dvh w-full flex-col p-safe-8">
	{@render children?.()}
	<ChildSafetyBar signedOut />
</main>
