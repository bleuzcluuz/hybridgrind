// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runningOn } from "#lib/test/platform.ts";
import LocationGate from "./LocationGate.svelte";

const { finishMock, state } = vi.hoisted(() => ({
	finishMock: vi.fn<(geohash: string) => Promise<void>>(),
	state: { geohash: null as string | null, pending: false },
}));

vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	hydratePreferences: () => Promise.resolve(),
	preferencesSnapshot: () => ({ geohash: state.geohash }),
	setPreferences: vi.fn(),
}));
vi.mock("#lib/location/location-reset.svelte.ts", () => ({
	locationReset: {
		get pending() {
			return state.pending;
		},
		finish: finishMock,
	},
}));

const geohash = "ezjmgyern222";

function renderGate() {
	render(LocationGate, {
		heading: "Browse",
		children: createRawSnippet<[{ geohash: string }]>((at) => ({
			render: () => `<p>Profiles at ${at().geohash}</p>`,
		})),
	});
}

beforeEach(() => {
	runningOn("macos");
	state.geohash = geohash;
	state.pending = true;
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

describe("LocationGate", () => {
	it("asks for a location when none is set", async () => {
		state.geohash = null;

		renderGate();

		await screen.findByRole("button");
		expect(finishMock).not.toHaveBeenCalled();
		expect(screen.queryByText(/^Profiles at/)).toBeNull();
	});

	it("opens right away without a reset", async () => {
		state.pending = false;

		renderGate();

		await screen.findByText(`Profiles at ${geohash}`);
		expect(finishMock).not.toHaveBeenCalled();
	});

	it("waits until the session has moved to the new location", async () => {
		let finish!: () => void;
		finishMock.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);

		renderGate();

		await screen.findByRole("status");
		expect(finishMock).toHaveBeenCalledExactlyOnceWith(geohash);
		expect(screen.queryByText(/^Profiles at/)).toBeNull();
		finish();
		await screen.findByText(`Profiles at ${geohash}`);
	});

	it("can try a failed move again", async () => {
		finishMock.mockRejectedValueOnce(new Error("refused"));
		finishMock.mockResolvedValueOnce();

		renderGate();
		await fireEvent.click(
			await screen.findByRole("button", { name: /retry|try again/i }),
		);

		await screen.findByText(`Profiles at ${geohash}`);
		expect(finishMock).toHaveBeenCalledTimes(2);
	});
});
