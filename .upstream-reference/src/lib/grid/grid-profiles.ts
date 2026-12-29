import type { GridProfile } from "./grid";

export function dedupeGridProfiles(
	items: readonly GridProfile[],
): GridProfile[] {
	const byId = new Map<number, GridProfile>();
	for (const item of items) {
		const existing = byId.get(item.id);
		if (
			!existing ||
			(existing.type === "lazy" && item.type === "rendered")
		) {
			byId.set(item.id, item);
		}
	}
	return [...byId.values()];
}

export function sortByDistance(
	profiles: readonly GridProfile[],
): GridProfile[] {
	let nearestAfter = Infinity;
	return profiles
		.toReversed()
		.map((profile) => {
			const known = profile.type === "rendered" ? profile.distance : null;
			const distance = known ?? nearestAfter;
			nearestAfter = Math.min(nearestAfter, distance);
			return { profile, distance };
		})
		.toReversed()
		.sort((a, b) => a.distance - b.distance)
		.map(({ profile }) => profile);
}

export function indexProfilesById(
	profiles: readonly GridProfile[],
): ReadonlyMap<number, number> {
	return new Map(profiles.map((profile, index) => [profile.id, index]));
}
