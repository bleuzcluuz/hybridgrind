import { registerAccountCache } from "#lib/api/account-caches.ts";
import { showAccountRestriction } from "#lib/api/account-status-state.svelte.ts";
import { updateLocation } from "#lib/api/browse/location.ts";
import { callMethod } from "#lib/api/methods.ts";
import { setPreferences } from "#lib/app-data/preferences.svelte.ts";
import { atHomeLocation } from "#lib/entitlements/honduras-hold.ts";

class LocationReset {
	pending = $state(false);

	async start(): Promise<void> {
		await setPreferences({ geohash: null, autoUpdateLocation: false });
		this.pending = true;
	}

	// Grindr picks a session's region from the profile's stored location, so move the profile before renewing the session.
	async finish(geohash: string): Promise<void> {
		await atHomeLocation(() => updateLocation({ geohash }));
		const session = await callMethod("refresh_session", { geohash });
		this.pending = false;
		showAccountRestriction(session.restriction);
	}

	cancel(): void {
		this.pending = false;
	}
}

export const locationReset = new LocationReset();

registerAccountCache({ reset: () => locationReset.cancel() });
