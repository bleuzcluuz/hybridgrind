// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearAccountCaches } from "#lib/api/account-caches.ts";
import { accountStatusState } from "#lib/api/account-status-state.svelte.ts";

const { calls, answers } = vi.hoisted(() => ({
	calls: [] as [string, unknown][],
	answers: {
		restriction: null as { kind: string } | null,
		move: null as Error | null,
	},
}));

vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	setPreferences: (preferences: unknown) => {
		calls.push(["setPreferences", preferences]);
		return Promise.resolve();
	},
}));
vi.mock("#lib/entitlements/honduras-hold.ts", () => ({
	atHomeLocation: (send: () => Promise<unknown>) => send(),
}));
vi.mock("#lib/api/browse/location.ts", () => ({
	updateLocation: (location: unknown) => {
		calls.push(["updateLocation", location]);
		return answers.move ? Promise.reject(answers.move) : Promise.resolve();
	},
}));
vi.mock("#lib/api/methods.ts", () => ({
	callMethod: (method: string, params: unknown) => {
		calls.push([method, params]);
		return Promise.resolve({
			profileId: 1,
			restriction: answers.restriction,
		});
	},
}));

const { locationReset } = await import("./location-reset.svelte");

const geohash = "ezjmgyern222";

beforeEach(() => {
	clearAccountCaches();
	calls.length = 0;
	answers.restriction = null;
	answers.move = null;
});

describe("locationReset", () => {
	it("forgets the location and waits for a new one", async () => {
		await locationReset.start();

		expect(calls).toEqual([
			["setPreferences", { geohash: null, autoUpdateLocation: false }],
		]);
		expect(locationReset.pending).toBe(true);
	});

	it("moves the profile before it renews the session there", async () => {
		await locationReset.start();
		calls.length = 0;

		await locationReset.finish(geohash);

		expect(calls).toEqual([
			["updateLocation", { geohash }],
			["refresh_session", { geohash }],
		]);
		expect(locationReset.pending).toBe(false);
		expect(accountStatusState.open).toBe(false);
	});

	it("asks again when the new location needs an age check too", async () => {
		answers.restriction = { kind: "ageVerification" };
		await locationReset.start();

		await locationReset.finish(geohash);

		expect(accountStatusState.open).toBe(true);
		expect(accountStatusState.status).toEqual({
			kind: "restriction",
			restriction: { kind: "ageVerification" },
		});
	});

	it("stays pending when the profile could not be moved", async () => {
		answers.move = new Error("refused");
		await locationReset.start();

		await expect(locationReset.finish(geohash)).rejects.toThrow("refused");

		expect(locationReset.pending).toBe(true);
		expect(calls.map(([call]) => call)).not.toContain("refresh_session");
	});

	it("ends with the account", async () => {
		await locationReset.start();

		clearAccountCaches();

		expect(locationReset.pending).toBe(false);
	});
});
