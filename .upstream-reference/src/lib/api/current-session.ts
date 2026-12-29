import { callMethod } from "#lib/api/methods.ts";
import { setMatureContentShown } from "#lib/platform/mature-content-opt-in.svelte.ts";

let signedIn: number | null = null;

export function signedInProfileIdSnapshot(): number | null {
	return signedIn;
}

export async function signedInProfileId(): Promise<number | null> {
	const { profileId } = await callMethod("current_session");
	if (profileId !== signedIn) setMatureContentShown(false);
	signedIn = profileId;
	return signedIn;
}
