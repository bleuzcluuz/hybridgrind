<script lang="ts">
	import { invoke } from "@tauri-apps/api/core";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { Spinner } from "#lib/components/ui/spinner/index.ts";
	import { Textarea } from "#lib/components/ui/textarea/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let message = $state("");
	let replyTo = $state("");
	let status = $state<"editing" | "sending" | "sent" | "failed">("editing");

	const sending = $derived(status === "sending");

	async function send(event: SubmitEvent) {
		event.preventDefault();
		status = "sending";
		try {
			await invoke("send_feedback", {
				message: message.trim(),
				replyTo: replyTo.trim() || null,
			});
			status = "sent";
		} catch (error) {
			console.error("Failed to send feedback", error);
			status = "failed";
		}
	}
</script>

{#if status === "sent"}
	<p role="status">{t("profile.report.childSafety.guide.form.sent")}</p>
{:else}
	<form class="flex flex-col gap-2" onsubmit={send}>
		<Textarea
			aria-label={t("profile.report.childSafety.guide.form.message")}
			placeholder={t("profile.report.childSafety.guide.form.message")}
			maxlength={4000}
			required
			disabled={sending}
			bind:value={message}
		/>
		<Input
			type="email"
			autocomplete="email"
			aria-label={t("profile.report.childSafety.guide.form.replyTo")}
			placeholder={t("profile.report.childSafety.guide.form.replyTo")}
			disabled={sending}
			bind:value={replyTo}
		/>
		{#if status === "failed"}
			<p role="alert" class="text-destructive">
				{t("profile.report.childSafety.guide.form.failed")}
			</p>
		{/if}
		<Button
			type="submit"
			aria-busy={sending}
			disabled={sending || !message.trim()}
		>
			{#if sending}<Spinner aria-hidden="true" />{/if}
			{t("profile.report.childSafety.guide.form.send")}
		</Button>
	</form>
{/if}
