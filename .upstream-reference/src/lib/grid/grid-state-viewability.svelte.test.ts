import { beforeEach, describe, expect, it, vi } from "vitest";

const { getGridMock } = vi.hoisted(() => ({ getGridMock: vi.fn() }));

vi.mock("./grid", () => ({
	getGrid: getGridMock,
	getCachedProfile: () => undefined,
	patchCachedProfile: vi.fn(),
	resolveLazyProfile: vi.fn(),
	setCachedProfile: vi.fn(),
}));
vi.mock("#lib/api/users/tags.ts", () => ({ getTags: vi.fn() }));
vi.mock("#lib/util/reconcile.ts", () => ({
	reconciler: { subscribe: () => () => {} },
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	getPreferences: () => Promise.resolve({}),
	preferencesLoaded: () => true,
	preferencesSnapshot: () => ({ geohash: null, stayOnline: true }),
	setPreferences: () => Promise.resolve(),
}));
vi.mock("#lib/location/auto-location.ts", () => ({
	autoLocation: {
		resolveGeohash: (geohash: string) => Promise.resolve(geohash),
	},
}));

import { clearAccountCaches } from "#lib/api/account-caches.ts";
import {
	markProfileUnviewable,
	markProfileViewable,
} from "#lib/api/users/profile-viewability.ts";
import { gridState } from "./grid-state.svelte";
import { lazy } from "./grid-test-helpers";

const page = (
	ids: number[],
	{ nextPage = null }: { nextPage?: number | null } = {},
) => ({ items: ids.map(lazy), nextPage });

const shownIds = () => gridState.items.map(({ id }) => id);

function holdNextAnswer() {
	const answer = Promise.withResolvers<ReturnType<typeof page>>();
	getGridMock.mockReset();
	getGridMock.mockReturnValueOnce(answer.promise);
	return {
		requested: () =>
			vi.waitFor(() => expect(getGridMock).toHaveBeenCalledOnce()),
		answer: answer.resolve,
	};
}

beforeEach(async () => {
	clearAccountCaches();
	getGridMock.mockReset();
	getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));
	gridState.load("9q8yyk8ytpxr");
	await vi.waitFor(() => expect(shownIds()).toEqual([1, 2, 3]));
});

describe("blocking and hiding", () => {
	it("removes a tile whose profile became unviewable", () => {
		markProfileUnviewable(1);

		expect(shownIds()).toEqual([2, 3]);
	});

	it("leaves the grid alone for a profile it does not hold", () => {
		markProfileUnviewable(4);

		expect(shownIds()).toEqual([1, 2, 3]);
	});

	it("keeps a profile out of a refresh that was already loading", async () => {
		const refresh = holdNextAnswer();
		const refreshed = gridState.refresh();
		await refresh.requested();

		markProfileUnviewable(2);
		refresh.answer(page([3, 2, 1], { nextPage: 1 }));
		await refreshed;

		expect(shownIds()).toEqual([3, 1]);
	});

	it("keeps a profile out of a next page that was already loading", async () => {
		const nextPage = holdNextAnswer();
		const paged = gridState.paging.run();
		await nextPage.requested();

		markProfileUnviewable(5);
		nextPage.answer(page([4, 5, 6], { nextPage: 2 }));
		await paged;

		expect(shownIds()).toEqual([1, 2, 3, 4, 6]);
		expect(gridState.nextPage).toBe(2);
	});

	it("keeps paging past a page that holds nobody viewable", async () => {
		markProfileUnviewable(4);
		getGridMock.mockResolvedValueOnce(page([4], { nextPage: 2 }));

		await gridState.paging.run();

		expect(shownIds()).toEqual([1, 2, 3]);
		expect(gridState.nextPage).toBe(2);
	});

	it("shows a profile again in its place once it is viewable", async () => {
		markProfileUnviewable(2);
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));

		markProfileViewable(2);

		await vi.waitFor(() => expect(shownIds()).toEqual([1, 2, 3]));
	});
});
