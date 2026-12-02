import { useState, useEffect } from "react";
import { Bell, CheckCircle2, Flame, MessageCircle, Radio, Send, RotateCcw, AlertCircle, CheckCircle } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import toast from "react-hot-toast";
import { BackToSettings } from "../../components/BackToSettings";
import { ToggleRow } from "../../components/ui/toggle-row";
import { useTranslation } from "react-i18next";
import { useSettingsHighlight } from "../../hooks/useSettingsHighlight";
import { testLocalNotification } from "../../services/localNotify";
import {
	CHAT_NOTIFICATIONS_ENABLED_KEY,
	FOREGROUND_NOTIFICATIONS_ENABLED_KEY,
	TAP_NOTIFICATIONS_ENABLED_KEY,
	isChatNotificationsEnabled,
	isForegroundNotificationsEnabled,
	isTapNotificationsEnabled,
	syncNotificationSettingsToNative,
} from "../../utils/notificationSettings";
import { validateWebPushKeys, generateWebPushKeyPair } from "../../utils/webpushKeys";

const RELAY_ENDPOINT_KEY = "grind_ios_relay_endpoint";
const RELAY_P256DH_KEY = "grind_ios_relay_p256dh";
const RELAY_AUTH_KEY = "grind_ios_relay_auth";
const RELAY_TOKEN_KEY = "grind_ios_relay_fcm_token";

const DEFAULT_ENDPOINT = "https://grind-ntfy-bridge.branch-jaysen.workers.dev";
const DEFAULT_P256DH = "BNt4ikGNUgurMRejftatZNKdsuN5CqgOSn-cT6hK0iESthf-EPO-4ChPJ1sIE8NKYgLD5hu0a1xIZ7XkIYRtNL8";
const DEFAULT_AUTH = "M08xbX0qUM2a_VyAy8COjQ";

/** Extract a readable message from any error-like value. */
function getErrorMessage(err: unknown): string {
	if (!err) return "Unknown error";
	if (typeof err === "string") return err;
	if (typeof err === "object") {
		const e = err as Record<string, unknown>;
		if (typeof e.error === "string") return e.error;
		if (typeof e.message === "string") return e.message;
		return JSON.stringify(err);
	}
	return String(err);
}

interface KeyStatus {
  p256dh: { isValid: boolean; message: string; format: string };
  auth: { isValid: boolean; message: string; format: string };
}

export function NotificationsPage() {
	const { t } = useTranslation();
	const highlightId = useSettingsHighlight();
	const [chatEnabled, setChatEnabled] = useState(() => isChatNotificationsEnabled());
	const [tapsEnabled, setTapsEnabled] = useState(() => isTapNotificationsEnabled());
	const [foregroundEnabled, setForegroundEnabled] = useState(() => isForegroundNotificationsEnabled());

	const [endpoint, setEndpoint] = useState(
		() => window.localStorage.getItem(RELAY_ENDPOINT_KEY) ?? DEFAULT_ENDPOINT
	);
	const [p256dh, setP256dh] = useState(() => window.localStorage.getItem(RELAY_P256DH_KEY) ?? DEFAULT_P256DH);
	const [auth, setAuth] = useState(() => window.localStorage.getItem(RELAY_AUTH_KEY) ?? DEFAULT_AUTH);
	const [proofCode, setProofCode] = useState("");
	const [activeToken, setActiveToken] = useState(() => window.localStorage.getItem(RELAY_TOKEN_KEY) ?? "");
	const [busy, setBusy] = useState(false);
	const [keyStatus, setKeyStatus] = useState<KeyStatus | null>(null);
	const [isRegenerating, setIsRegenerating] = useState(false);

	// Validate keys on mount and when they change
	const validateKeys = async () => {
		const result = await validateWebPushKeys(p256dh, auth);
		setKeyStatus({
			p256dh: { isValid: result.p256dh.isValid, message: result.p256dh.message, format: result.p256dh.format },
			auth: { isValid: result.auth.isValid, message: result.auth.message, format: result.auth.format },
		});
	};

	// Run validation when p256dh or auth change
	useEffect(() => {
		validateKeys();
	}, [p256dh, auth]);

	const setFlag = (key: string, value: boolean) => {
		window.localStorage.setItem(key, String(value));
		syncNotificationSettingsToNative();
	};

	const handleEnroll = async () => {
		if (!endpoint.trim() || !p256dh.trim() || !auth.trim()) {
			toast.error("Enter your Worker URL, p256dh, and auth keys first");
			return;
		}
		window.localStorage.setItem(RELAY_ENDPOINT_KEY, endpoint.trim());
		window.localStorage.setItem(RELAY_P256DH_KEY, p256dh.trim());
		window.localStorage.setItem(RELAY_AUTH_KEY, auth.trim());
		setBusy(true);
		try {
			await invoke("ios_relay_enroll", {
				args: { endpoint: endpoint.trim(), p256dh: p256dh.trim(), auth: auth.trim() },
			});
			toast.success("Verification code sent to your ntfy app!");
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			setBusy(false);
		}
	};

	const handleConfirm = async () => {
		if (!proofCode.trim()) {
			toast.error("Paste the 22-character code from your ntfy notification");
			return;
		}
		setBusy(true);
		try {
			const res = await invoke<{ status: string; fcmToken?: string }>("ios_relay_confirm", {
				args: {
					endpoint: endpoint.trim(),
					p256dh: p256dh.trim(),
					auth: auth.trim(),
					code: proofCode.trim(),
				},
			});
			if (res.status === "ready" && res.fcmToken) {
				window.localStorage.setItem(RELAY_TOKEN_KEY, res.fcmToken);
				setActiveToken(res.fcmToken);
				setProofCode("");
				toast.success("Fast Mode active! Lock-screen ntfy alerts enabled.");
			} else {
				toast("Server still registering—tap Confirm again in 5 seconds.");
			}
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			setBusy(false);
		}
	};

	const handleRegenerateKeys = async () => {
		setIsRegenerating(true);
		try {
			const { publicKeyRaw, authSecret } = await generateWebPushKeyPair();
			setP256dh(publicKeyRaw);
			setAuth(authSecret);
			window.localStorage.setItem(RELAY_P256DH_KEY, publicKeyRaw);
			window.localStorage.setItem(RELAY_AUTH_KEY, authSecret);
			toast.success("New relay keys generated! Save them to your Cloudflare Worker.");
			await validateKeys();
		} catch (err) {
			toast.error(getErrorMessage(err));
		} finally {
			setIsRegenerating(false);
		}
	};

	return (
		<section className="app-screen">
			<header className="mb-7">
				<BackToSettings />
				<h1 className="app-title mb-1">{t("settings.notifications")}</h1>
				<p className="app-subtitle">{t("notifications_page.subtitle")}</p>
			</header>

			<div className="grid gap-6">
				<div className="surface-card overflow-hidden divide-y divide-[var(--border)]">
					<ToggleRow
						id="notif-chat-enabled"
						highlighted={highlightId === "notif-chat-enabled"}
						icon={<MessageCircle className="h-5 w-5" />}
						iconClass="bg-blue-500/15 text-blue-400"
						label={t("notifications_page.chat_enabled")}
						description={t("notifications_page.chat_enabled_desc")}
						checked={chatEnabled}
						onChange={(checked) => {
							setChatEnabled(checked);
							setFlag(CHAT_NOTIFICATIONS_ENABLED_KEY, checked);
						}}
					/>
					<ToggleRow
						id="notif-taps-enabled"
						highlighted={highlightId === "notif-taps-enabled"}
						icon={<Flame className="h-5 w-5" />}
						iconClass="bg-orange-500/15 text-orange-400"
						label={t("notifications_page.taps_enabled")}
						description={t("notifications_page.taps_enabled_desc")}
						checked={tapsEnabled}
						onChange={(checked) => {
							setTapsEnabled(checked);
							setFlag(TAP_NOTIFICATIONS_ENABLED_KEY, checked);
						}}
					/>
					<ToggleRow
						id="notif-foreground"
						highlighted={highlightId === "notif-foreground"}
						icon={<Bell className="h-5 w-5" />}
						iconClass="bg-[var(--surface-2)] text-[var(--text-muted)]"
						label={t("notifications_page.foreground")}
						description={t("notifications_page.foreground_desc")}
						checked={foregroundEnabled}
						onChange={(checked) => {
							setForegroundEnabled(checked);
							setFlag(FOREGROUND_NOTIFICATIONS_ENABLED_KEY, checked);
						}}
					/>
				</div>

				{/* Background Push Relay (push.opengrind.org -> Cloudflare Worker -> ntfy) */}
				<div className="surface-card p-4 space-y-3">
					<div className="flex items-center justify-between">
						<div className="flex items-center gap-2.5">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
								<Radio className="h-5 w-5" />
							</div>
							<div>
								<h2 className="text-sm font-semibold text-[var(--text)]">Background Push Relay (ntfy)</h2>
								<p className="text-xs text-[var(--text-muted)]">24/7 lock-screen alerts when GR!ND is closed</p>
							</div>
						</div>
						{activeToken && (
							<span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
								<CheckCircle2 className="h-3.5 w-3.5" /> Active
							</span>
						)}
					</div>

					<div className="space-y-2 pt-1">
						<div className="space-y-1">
							<label className="block text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">
								Worker URL
							</label>
							<input
								type="url"
								value={endpoint}
								onChange={(e) => setEndpoint(e.target.value)}
								placeholder="Cloudflare Worker URL (e.g. https://grind-ntfy-bridge.branch-jaysen.workers.dev)"
								className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
							/>
						</div>
						<div className="space-y-1">
							<label className="block text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">
								ntfy Topic (e.g. bleuGRNDmewd)
							</label>
							<input
								type="text"
								value={p256dh}
								onChange={(e) => setP256dh(e.target.value)}
								placeholder="ntfy Topic (e.g. bleuGRNDmewd)"
								className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs text-[var(--text)]"
							/>
						</div>
						<div className="space-y-1">
							<label className="block text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">
								Relay Token / Secret
							</label>
							<input
								type="text"
								value={auth}
								onChange={(e) => setAuth(e.target.value)}
								placeholder="Relay Token / Secret (WEBPUSH_AUTH)"
								className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs text-[var(--text)]"
							/>
						</div>
					</div>

					<button
						type="button"
						disabled={busy}
						onClick={handleEnroll}
						className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-black transition-opacity disabled:opacity-50"
					>
						<Send className="h-3.5 w-3.5" />
						1. Send Verification Code to ntfy
					</button>

					<div className="flex gap-2 pt-1">
						<input
							type="text"
							value={proofCode}
							onChange={(e) => setProofCode(e.target.value)}
							placeholder="Paste 22-char code from ntfy"
							className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs text-[var(--text)]"
						/>
						<button
							type="button"
							disabled={busy}
							onClick={handleConfirm}
							className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-card)] disabled:opacity-50"
						>
							2. Confirm
						</button>
					</div>
				</div>

				<div className="flex justify-center pt-1">
					<button
						type="button"
						onClick={async () => {
							const ok = await testLocalNotification();
							if (ok) {
								toast.success(t("notifications_page.test_sent", { defaultValue: "Test notification sent" }));
							} else {
								toast.error(t("notifications_page.test_failed", { defaultValue: "Failed to send notification" }));
							}
						}}
						className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-[0.98]"
					>
						<Bell className="h-4 w-4 text-[var(--accent)]" />
						{t("notifications_page.test_button", { defaultValue: "Test Notification" })}
					</button>
				</div>
			</div>
		</section>
	);
}