import { playReviewerSignedIn } from "#lib/platform/play-review.ts";
import { isPlayBuild } from "#lib/platform/store.ts";

export const CHILD_SAFETY_CONTACT = "admin@opengrind.org";
export const CHILD_SAFETY_STANDARDS = "https://opengrind.org/child-safety";
const SHOWN_WHEN_SIGNED_OUT: boolean = false;

const ROUTES_WITH_INLINE_REPORT: ReadonlySet<string | null> = new Set([
	"/(protected)/(navbar)/profile/[profileId]",
	"/(protected)/chat/[conversationId]",
]);

// Everyone can report from the profile and message menus; Google Play's reviewers get it at a glance
export function childSafetyReportShown(): boolean {
	return playReviewerSignedIn();
}

export function childSafetyBarShown({
	signedOut,
	routeId,
}: {
	signedOut: boolean;
	routeId: string | null;
}): boolean {
	if (signedOut) return SHOWN_WHEN_SIGNED_OUT && isPlayBuild();
	return playReviewerSignedIn() && !ROUTES_WITH_INLINE_REPORT.has(routeId);
}
