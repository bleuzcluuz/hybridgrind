import type { LazyGridProfile, RenderedGridProfile } from "./grid";

export function lazy(id: number): LazyGridProfile {
	return { type: "lazy", id, unread: null, isVisiting: false };
}

export function rendered({
	id,
	isFavorite = false,
	distance = null,
}: {
	id: number;
	isFavorite?: boolean;
	distance?: number | null;
}): RenderedGridProfile {
	return {
		type: "rendered",
		id,
		displayName: `Profile ${id}`,
		age: null,
		distance,
		profilePhotosHashes: null,
		unread: null,
		onlineUntil: null,
		seen: null,
		isFavorite,
		isVisiting: false,
		hasChattedInLast24Hrs: false,
		rightNow: "NOT_ACTIVE",
	};
}
