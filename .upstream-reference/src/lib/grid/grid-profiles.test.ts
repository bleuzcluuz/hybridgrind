import { describe, expect, it } from "vitest";

import {
	dedupeGridProfiles,
	indexProfilesById,
	sortByDistance,
} from "./grid-profiles";
import { lazy, rendered } from "./grid-test-helpers";

describe("dedupeGridProfiles", () => {
	it("keeps the first occurrence of a rendered profile in place", () => {
		const first = { ...rendered({ id: 2 }), displayName: "First" };
		const profiles = dedupeGridProfiles([
			rendered({ id: 1 }),
			first,
			rendered({ id: 3 }),
			{ ...rendered({ id: 2 }), displayName: "Second" },
		]);

		expect(profiles).toEqual([
			rendered({ id: 1 }),
			first,
			rendered({ id: 3 }),
		]);
	});

	it("lets a rendered row replace a lazy one at the lazy row's position", () => {
		const profiles = dedupeGridProfiles([
			lazy(1),
			rendered({ id: 2 }),
			rendered({ id: 1 }),
		]);

		expect(profiles).toEqual([rendered({ id: 1 }), rendered({ id: 2 })]);
	});

	it("never lets a lazy row replace a rendered one", () => {
		const profiles = dedupeGridProfiles([
			rendered({ id: 1 }),
			rendered({ id: 2 }),
			lazy(1),
		]);

		expect(profiles).toEqual([rendered({ id: 1 }), rendered({ id: 2 })]);
	});
});

describe("sortByDistance", () => {
	const sortedIds = (distances: (number | null)[]) =>
		sortByDistance(
			distances.map((distance, id) => rendered({ id, distance })),
		).map(({ id }) => id);

	it.each([
		{
			behavior: "moves a far profile listed early to its own distance",
			distances: [100, 9000, 200, 8000, 10_000],
			expected: [0, 2, 3, 1, 4],
		},
		{
			behavior:
				"keeps a profile without a distance before the nearest one listed after it",
			distances: [100, null, 9000, 200, 300],
			expected: [0, 1, 3, 4, 2],
		},
		{
			behavior:
				"keeps profiles without a distance where a run of far ones started",
			distances: [100, 200, 7000, null, 5000, null, 300, 6000],
			expected: [0, 1, 3, 5, 6, 4, 7, 2],
		},
		{
			behavior:
				"keeps profiles without a distance at the end of the page last",
			distances: [100, 9000, 200, null, null],
			expected: [0, 2, 1, 3, 4],
		},
		{
			behavior: "keeps a page where nobody has a distance as it came",
			distances: [null, null, null, null],
			expected: [0, 1, 2, 3],
		},
		{
			behavior: "keeps the order of equal distances, 0 m included",
			distances: [500, 0, 0, null, 0, 500],
			expected: [1, 2, 3, 4, 0, 5],
		},
		{
			behavior: "returns an empty page empty",
			distances: [],
			expected: [],
		},
	])("$behavior", ({ distances, expected }) => {
		expect(sortedIds(distances)).toEqual(expected);
	});

	it("places a lazy profile like one without a distance", () => {
		const sorted = sortByDistance([
			rendered({ id: 1, distance: 100 }),
			rendered({ id: 2, distance: 9000 }),
			lazy(3),
			rendered({ id: 4, distance: 200 }),
		]);

		expect(sorted.map(({ id }) => id)).toEqual([1, 3, 4, 2]);
	});
});

describe("indexProfilesById", () => {
	it("maps each id to its position", () => {
		const index = indexProfilesById([
			rendered({ id: 7 }),
			lazy(3),
			rendered({ id: 5 }),
		]);

		expect([...index]).toEqual([
			[7, 0],
			[3, 1],
			[5, 2],
		]);
	});
});
