// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const playReviewerSignedIn = vi.hoisted(() => vi.fn<() => boolean>());
vi.mock("#lib/platform/play-review.ts", () => ({ playReviewerSignedIn }));

import ChildSafetyFeedbackForm from "./ChildSafetyFeedbackForm.svelte";
import ChildSafetyGuide from "./ChildSafetyGuide.svelte";

const SEND = { name: "Send to Open Grind" };

async function write(message: string) {
	render(ChildSafetyFeedbackForm);
	await fireEvent.input(screen.getByLabelText("What happened?"), {
		target: { value: message },
	});
}

afterEach(() => {
	cleanup();
	invoke.mockReset();
});

describe("the child safety feedback form", () => {
	it("sends the message without a reply address", async () => {
		invoke.mockResolvedValue(undefined);
		await write("  Someone looks underage  ");
		await fireEvent.click(screen.getByRole("button", SEND));
		expect(invoke).toHaveBeenCalledWith("send_feedback", {
			message: "Someone looks underage",
			replyTo: null,
		});
		expect((await screen.findByRole("status")).textContent).toBe(
			"Sent to Open Grind.",
		);
	});

	it("keeps the message and says so when sending fails", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		invoke.mockRejectedValue("offline");
		await write("Someone looks underage");
		await fireEvent.click(screen.getByRole("button", SEND));
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Couldn’t send",
		);
		expect(
			screen.getByLabelText<HTMLTextAreaElement>("What happened?").value,
		).toBe("Someone looks underage");
	});
});

describe("the child safety guide", () => {
	it.each([true, false])(
		"offers the form to Google Play's reviewers only (%s)",
		(reviewer) => {
			playReviewerSignedIn.mockReturnValue(reviewer);
			render(ChildSafetyGuide, { props: { open: true } });
			expect(screen.queryByRole("button", SEND) !== null).toBe(reviewer);
		},
	);
});
