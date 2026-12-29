// @vitest-environment jsdom

import { cleanup, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getProfileMock } = vi.hoisted(() => ({ getProfileMock: vi.fn() }));

vi.mock("#lib/api/users/profiles.ts", async (importOriginal) => ({
	...(await importOriginal<typeof import("#lib/api/users/profiles.ts")>()),
	getProfile: getProfileMock,
}));
vi.mock("#lib/util/media.ts", () => ({
	profileMediaUrl: ({
		mediaHash,
		size,
	}: {
		mediaHash: string;
		size: string;
	}) => `https://cdn.test/${size}/${mediaHash}`,
}));
vi.mock("#lib/components/feedback/DataRefreshControl.svelte", () => ({
	default: vi.fn(),
}));

import { runningOn } from "#lib/test/platform.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { flush, fullProfile } from "./profile-pager-test-helpers";
import {
	gridRow,
	PROFILE_ID,
	renderPane,
	ROW_HASH,
} from "./profile-pane-test-helpers";

const MAIN_PHOTO_HASH = "mainphoto";
const PHOTO_ROW = '[data-slot="profile-photo-row"]';

function photoSources(section: HTMLElement): (string | null)[] {
	return [...section.querySelectorAll(".carousel img")].map((image) =>
		image.getAttribute("src"),
	);
}

beforeEach(() => {
	vi.clearAllMocks();
	runningOn("windows");
});

afterEach(cleanup);

describe("ProfilePane locked profile", () => {
	const LOCKED_LABEL =
		"This profile is too far away for a free Grindr account";

	function photoRow(section: HTMLElement): HTMLElement {
		return section.querySelector<HTMLElement>(PHOTO_ROW)!;
	}

	function partialProfile({
		profileImageMediaHash,
	}: {
		profileImageMediaHash: string | null;
	}): Profile {
		return {
			...fullProfile({ profileId: PROFILE_ID }),
			profileType: "PARTIAL",
			profileImageMediaHash,
		};
	}

	it("keeps the row photo element and explains why the others are missing", async () => {
		const response = Promise.withResolvers<Profile>();
		getProfileMock.mockReturnValueOnce(response.promise);
		const { section } = renderPane({ active: true, row: gridRow() });
		await tick();
		const rowPhoto = section.querySelector(".carousel img");
		expect(within(photoRow(section)).queryByText(LOCKED_LABEL)).toBeNull();

		response.resolve(partialProfile({ profileImageMediaHash: null }));
		await flush();

		expect(photoSources(section)).toEqual([
			`https://cdn.test/full/${ROW_HASH}`,
		]);
		expect(section.querySelector(".carousel img")).toBe(rowPhoto);
		expect(within(photoRow(section)).getByText(LOCKED_LABEL)).toBeTruthy();
	});

	it("shows the main photo Grindr still names when no grid row led here", async () => {
		getProfileMock.mockResolvedValue(
			partialProfile({ profileImageMediaHash: MAIN_PHOTO_HASH }),
		);
		const { section } = renderPane({ active: true, row: null });
		await flush();

		expect(photoSources(section)).toEqual([
			`https://cdn.test/full/${MAIN_PHOTO_HASH}`,
		]);
		expect(within(photoRow(section)).getByText(LOCKED_LABEL)).toBeTruthy();
	});

	it("shows only the explanation when no photo is known", async () => {
		getProfileMock.mockResolvedValue(
			partialProfile({ profileImageMediaHash: null }),
		);
		const { section } = renderPane({ active: true, row: null });
		await flush();

		expect(photoSources(section)).toEqual([]);
		expect(within(photoRow(section)).getByText(LOCKED_LABEL)).toBeTruthy();
	});

	it("keeps the silhouette for a full profile without photos", async () => {
		getProfileMock.mockResolvedValue(
			fullProfile({ profileId: PROFILE_ID }),
		);
		const { section } = renderPane({ active: true, row: gridRow() });
		await flush();

		expect(photoSources(section)).toEqual([]);
		expect(within(photoRow(section)).queryByText(LOCKED_LABEL)).toBeNull();
	});
});
