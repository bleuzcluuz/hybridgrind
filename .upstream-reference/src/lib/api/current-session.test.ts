import { describe, expect, it, vi } from "vitest";

const { callMethod } = vi.hoisted(() => ({ callMethod: vi.fn() }));
vi.mock("#lib/api/methods.ts", () => ({ callMethod }));

import {
	matureContentShown,
	setMatureContentShown,
} from "#lib/platform/mature-content-opt-in.svelte.ts";
import { signedInProfileId } from "./current-session";

async function signedInAs(profileId: number | null) {
	callMethod.mockResolvedValueOnce({ profileId });
	await signedInProfileId();
}

describe("the mature content opt-in", () => {
	it("lasts while the same account stays signed in", async () => {
		await signedInAs(1);
		setMatureContentShown(true);

		await signedInAs(1);

		expect(matureContentShown()).toBe(true);
	});

	it.each([2, null])(
		"is dropped when the account changes to %s",
		async (next) => {
			await signedInAs(1);
			setMatureContentShown(true);

			await signedInAs(next);

			expect(matureContentShown()).toBe(false);
		},
	);
});
