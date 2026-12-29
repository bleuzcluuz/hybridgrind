<script lang="ts">
	import type { Snippet } from "svelte";

	import {
		hydratePreferences,
		preferencesSnapshot,
	} from "#lib/app-data/preferences.svelte.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import LocationEmpty from "#lib/components/location-chooser/LocationEmpty.svelte";
	import { Spinner } from "#lib/components/ui/spinner/index.ts";
	import { locationReset } from "#lib/location/location-reset.svelte.ts";

	let {
		heading,
		children,
	}: { heading: string; children: Snippet<[{ geohash: string }]> } = $props();

	let preferencesHydrated = $state(hydratePreferences());
	const geohash = $derived(preferencesSnapshot().geohash);
	let attempts = $state(0);
	const moved = $derived.by(() => {
		void attempts;
		return geohash !== null && locationReset.pending
			? locationReset.finish(geohash)
			: null;
	});
</script>

{#snippet centered(content: Snippet)}
	<main class="screen-nav-host">
		<h1 class="sr-only">{heading}</h1>
		<div class="size-full overflow-y-auto overscroll-none">
			<div class="flex min-h-full w-full pb-nav-clear">
				<div class="m-auto flex max-w-full">
					{@render content()}
				</div>
			</div>
		</div>
	</main>
{/snippet}

{#snippet empty()}
	<LocationEmpty />
{/snippet}

{#snippet moving()}
	<Spinner class="size-8" />
{/snippet}

{#await preferencesHydrated then}
	{#if geohash === null}
		{@render centered(empty)}
	{:else}
		{#await moved}
			{@render centered(moving)}
		{:then}
			{@render children({ geohash })}
		{:catch error}
			{#snippet failed()}
				<ApiErrorDisplay
					{error}
					onRetry={() => (attempts += 1)}
					class="m-auto"
				/>
			{/snippet}
			{@render centered(failed)}
		{/await}
	{/if}
{:catch error}
	{#snippet failed()}
		<ApiErrorDisplay
			{error}
			onRetry={() => (preferencesHydrated = hydratePreferences())}
			class="m-auto"
		/>
	{/snippet}
	{@render centered(failed)}
{/await}
