import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchRestMock } = vi.hoisted(() => ({ fetchRestMock: vi.fn() }));

vi.mock("#lib/api/transport.ts", async (importOriginal) => ({
	...(await importOriginal<typeof import("#lib/api/transport.ts")>()),
	fetchRest: fetchRestMock,
}));

import { clearAccountCaches } from "#lib/api/account-caches.ts";
import {
	isProfileViewable,
	markProfileUnviewable,
	markProfileViewable,
	onProfileViewabilityChange,
} from "#lib/api/users/profile-viewability.ts";
import {
	getProfile,
	ProfileUnavailableError,
	refreshProfile,
} from "#lib/api/users/profiles.ts";
import { pendingRequest } from "#lib/test/pending-request.ts";

const PROFILE_ID = 42;

beforeEach(() => {
	clearAccountCaches();
});

describe("markProfileUnviewable", () => {
	it("notifies listeners once per profile", () => {
		const listener = vi.fn();
		const unsubscribe = onProfileViewabilityChange(listener);

		markProfileUnviewable(PROFILE_ID);
		markProfileUnviewable(PROFILE_ID);

		expect(isProfileViewable(PROFILE_ID)).toBe(false);
		expect(listener).toHaveBeenCalledExactlyOnceWith({
			profileId: PROFILE_ID,
			viewable: false,
		});

		unsubscribe();
	});

	it("stops notifying an unsubscribed listener", () => {
		const listener = vi.fn();
		onProfileViewabilityChange(listener)();

		markProfileUnviewable(PROFILE_ID);

		expect(listener).not.toHaveBeenCalled();
	});
});

describe("markProfileViewable", () => {
	it("restores a profile and lets it be marked again", () => {
		const listener = vi.fn();
		const unsubscribe = onProfileViewabilityChange(listener);

		markProfileUnviewable(PROFILE_ID);
		markProfileViewable(PROFILE_ID);

		expect(isProfileViewable(PROFILE_ID)).toBe(true);
		expect(listener).toHaveBeenLastCalledWith({
			profileId: PROFILE_ID,
			viewable: true,
		});

		markProfileUnviewable(PROFILE_ID);

		expect(listener).toHaveBeenCalledTimes(3);

		unsubscribe();
	});

	it("announces a profile the server hid on its own", () => {
		const listener = vi.fn();
		const unsubscribe = onProfileViewabilityChange(listener);

		markProfileViewable(PROFILE_ID);

		expect(listener).toHaveBeenCalledExactlyOnceWith({
			profileId: PROFILE_ID,
			viewable: true,
		});

		unsubscribe();
	});
});

describe("opened profiles", () => {
	it("marks a loaded profile that a refresh finds unavailable", async () => {
		pendingRequest(fetchRestMock).succeed({
			profiles: [{ displayName: "Ada" }],
		});
		await getProfile(PROFILE_ID);
		expect(isProfileViewable(PROFILE_ID)).toBe(true);

		pendingRequest(fetchRestMock).succeed({ profiles: [] });

		await expect(refreshProfile(PROFILE_ID)).rejects.toThrow(
			ProfileUnavailableError,
		);
		expect(isProfileViewable(PROFILE_ID)).toBe(false);
	});
});

describe("account switch", () => {
	it("forgets profiles marked for the previous account", () => {
		markProfileUnviewable(PROFILE_ID);

		clearAccountCaches();

		expect(isProfileViewable(PROFILE_ID)).toBe(true);
	});

	it("marks nobody for the next account when an opened profile answers after a sign-out", async () => {
		const request = pendingRequest(fetchRestMock);
		const opened = getProfile(PROFILE_ID);
		clearAccountCaches();
		request.succeed({ profiles: [] });

		await expect(opened).rejects.toThrow(ProfileUnavailableError);
		expect(isProfileViewable(PROFILE_ID)).toBe(true);
	});
});
