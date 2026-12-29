import { beforeEach, describe, expect, it, vi } from "vitest";

const { getGridMock, showErrorToastMock } = vi.hoisted(() => ({
	getGridMock: vi.fn(),
	showErrorToastMock: vi.fn(),
}));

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
vi.mock("#lib/api/error-toast.ts", () => ({
	showErrorToast: showErrorToastMock,
}));
vi.mock("#lib/location/auto-location.ts", () => ({
	autoLocation: {
		resolveGeohash: (geohash: string) => Promise.resolve(geohash),
	},
}));

import { gridState } from "./grid-state.svelte";

const page = (
	ids: number[],
	{ nextPage = null }: { nextPage?: number | null } = {},
) => ({ items: ids.map((id) => ({ id, type: "lazy" })), nextPage });

async function settle() {
	await vi.waitFor(() => expect(getGridMock).toHaveBeenCalled());
	await Promise.resolve();
}

describe("a failed page", () => {
	beforeEach(async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		showErrorToastMock.mockClear();
		getGridMock.mockReset();
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));
		gridState.reset();
		gridState.load("9q8yyk8ytpxr");
		await settle();
		getGridMock.mockReset();
		getGridMock.mockRejectedValueOnce(new Error("offline"));
		await gridState.paging.run();
		getGridMock.mockReset();
		getGridMock.mockResolvedValue(page([4, 5, 6], { nextPage: 2 }));
	});

	it("holds the failure instead of asking for the page again", async () => {
		await gridState.paging.run();
		await gridState.paging.run();

		expect(getGridMock).not.toHaveBeenCalled();
		expect(gridState.paging.failure?.message).toBe("offline");
		expect(gridState.nextPage).toBe(1);
		expect(showErrorToastMock).not.toHaveBeenCalled();
	});

	it("asks for the same page on retry and keeps paging after it", async () => {
		gridState.paging.retry();
		await vi.waitFor(() => expect(gridState.nextPage).toBe(2));

		expect(getGridMock).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ pageNumber: 1 }),
		);
		expect(gridState.paging.failure).toBeNull();

		getGridMock.mockResolvedValue(page([7]));
		await gridState.paging.run();

		expect(gridState.items.map((item) => item.id)).toEqual([
			1, 2, 3, 4, 5, 6, 7,
		]);
		expect(gridState.nextPage).toBeNull();
	});

	it("lets a pull-to-refresh clear the failure", async () => {
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));

		await gridState.refresh({ keepLoadedPages: false });
		expect(gridState.paging.failure).toBeNull();
		await gridState.paging.run();

		expect(getGridMock).toHaveBeenLastCalledWith(
			expect.objectContaining({ pageNumber: 1 }),
		);
		expect(gridState.nextPage).toBe(2);
	});

	it("keeps the failure through a refresh that fails too", async () => {
		getGridMock.mockRejectedValueOnce(new Error("still offline"));

		await gridState.refresh({ background: true });
		await gridState.paging.run();

		expect(getGridMock).toHaveBeenCalledOnce();
		expect(gridState.paging.failure?.message).toBe("offline");
	});

	it("lets starting over clear the failure", async () => {
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));

		gridState.retry();
		await settle();
		await gridState.paging.run();

		expect(gridState.paging.failure).toBeNull();
		expect(getGridMock).toHaveBeenLastCalledWith(
			expect.objectContaining({ pageNumber: 1 }),
		);
		expect(gridState.nextPage).toBe(2);
	});

	it("drops a failure that lands after the grid started over", async () => {
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));
		gridState.retry();
		await settle();
		const slowPage = Promise.withResolvers<never>();
		getGridMock.mockReturnValueOnce(slowPage.promise);
		const paged = gridState.paging.run();

		getGridMock.mockResolvedValueOnce(page([8, 9], { nextPage: 1 }));
		gridState.retry();
		await vi.waitFor(() =>
			expect(gridState.items.map((item) => item.id)).toEqual([8, 9]),
		);
		slowPage.reject(new Error("late"));
		await paged;

		expect(gridState.paging.failure).toBeNull();
	});
});

describe("a page that lands around a refresh", () => {
	const slowPage = () => {
		const answer = Promise.withResolvers<ReturnType<typeof page>>();
		getGridMock.mockReset();
		getGridMock.mockReturnValueOnce(answer.promise);
		return answer;
	};
	const shownIds = () => gridState.items.map((item) => item.id);

	beforeEach(async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		getGridMock.mockReset();
		getGridMock.mockResolvedValueOnce(page([1, 2, 3], { nextPage: 1 }));
		gridState.reset();
		gridState.load("9q8yyk8ytpxr");
		await vi.waitFor(() => expect(shownIds()).toEqual([1, 2, 3]));
	});

	it("still shows after the refresh failed", async () => {
		const nextPage = slowPage();
		const paged = gridState.paging.run();
		getGridMock.mockRejectedValueOnce(new Error("offline"));
		await gridState.refresh({ background: true });

		nextPage.resolve(page([4, 5], { nextPage: 2 }));
		await paged;

		expect(shownIds()).toEqual([1, 2, 3, 4, 5]);
		expect(gridState.nextPage).toBe(2);
	});

	it("stays behind the first page a slower refresh brings", async () => {
		const nextPage = slowPage();
		const paged = gridState.paging.run();
		const firstPage = Promise.withResolvers<ReturnType<typeof page>>();
		getGridMock.mockReturnValueOnce(firstPage.promise);
		const refreshed = gridState.refresh({ background: true });

		nextPage.resolve(page([4, 5], { nextPage: 2 }));
		await paged;
		firstPage.resolve(page([3, 1, 2], { nextPage: 1 }));
		await refreshed;

		expect(shownIds()).toEqual([3, 1, 2, 4, 5]);
		expect(gridState.nextPage).toBe(2);
	});

	it("is dropped once the refresh landed", async () => {
		const nextPage = slowPage();
		const paged = gridState.paging.run();
		getGridMock.mockResolvedValueOnce(page([2, 3, 6], { nextPage: 1 }));
		await gridState.refresh({ background: true });

		nextPage.resolve(page([4, 5], { nextPage: 2 }));
		await paged;

		expect(shownIds()).toEqual([2, 3, 6]);
		expect(gridState.nextPage).toBe(1);
	});
});
