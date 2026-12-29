package org.opengrind.push

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.service.notification.StatusBarNotification
import androidx.annotation.StringRes
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.opengrind.R
import org.opengrind.disguise.Disguise
import org.opengrind.language.NativeLanguage
import org.opengrind.push.ConversationNotification.Withdrawal

object PushNotifier {
	const val EXTRA_DEEPLINK = "org.opengrind.push.extra.DEEPLINK"

	private const val MESSAGES_CHANNEL = "org.opengrind.push.messages"
	private const val TAPS_CHANNEL = "org.opengrind.push.taps"
	private const val EXTRA_SENDER_ID = "org.opengrind.push.extra.SENDER_ID"
	private const val HEADER_ID = 0

	fun apply(context: Context, decision: PushDecision) = applyAll(context, listOf(decision))

	@Synchronized
	fun applyAll(context: Context, decisions: List<PushDecision>) {
		val withdrawn = decisions.filterIsInstance<PushDecision.DismissNotification>()
		val keys = withdrawn.mapTo(HashSet()) { it.dedupeKey }
		val before = active(context)
		val posted = HashSet<PostedCard>()
		val removed = HashSet<PostedCard>()
		for (batch in NotifyBatches.of(decisions)) notify(context, batch, keys)?.let(posted::add)
		for (decision in decisions) {
			when (decision) {
				is PushDecision.DismissSender -> removed += dismiss(context) {
					it.notification.extras.getString(EXTRA_SENDER_ID) in decision.senderIds
				}
				is PushDecision.DismissConversation -> {
					NotificationManagerCompat.from(context).cancel(MESSAGES_CHANNEL, decision.postedId)
					removed += PostedCard(MESSAGES_CHANNEL, decision.postedId)
				}
				is PushDecision.Notify, is PushDecision.DismissNotification, PushDecision.Ignore -> Unit
			}
		}
		if (withdrawn.isNotEmpty()) removed += withdraw(context, withdrawn, keys, posted + removed)
		updateHeaders(context, before, posted, removed)
	}

	@Synchronized
	fun dismissConversation(context: Context, conversationId: String, dedupeKey: String?) {
		val decision = PushDecision.DismissConversation(conversationId)
		val before = active(context)
		val card = before.firstOrNull { it.tag == MESSAGES_CHANNEL && it.id == decision.postedId }
		val withdrawal = if (card == null || dedupeKey == null) {
			Withdrawal.Untouched
		} else {
			ConversationNotification.withdraw(context, card, setOf(dedupeKey))
		}
		when (withdrawal) {
			Withdrawal.Untouched -> apply(context, decision)
			Withdrawal.Updated -> Unit
			Withdrawal.Removed -> updateHeaders(
				context,
				before,
				posted = emptySet(),
				removed = setOf(PostedCard(MESSAGES_CHANNEL, decision.postedId)),
			)
		}
	}

	@Synchronized
	fun cancelAll(context: Context) {
		dismiss(context) { it.tag == MESSAGES_CHANNEL || it.tag == TAPS_CHANNEL }
	}

	fun shownConversations(context: Context): List<PushPoll.ShownConversation> =
		active(context)
			.filter { it.tag == MESSAGES_CHANNEL }
			.mapNotNull(ConversationNotification::shown)

	fun notificationsPermitted(context: Context): Boolean =
		NotificationManagerCompat.from(context).areNotificationsEnabled()

	fun channelBlocked(context: Context, kind: PushKind): Boolean {
		val channel = NotificationManagerCompat.from(context)
			.getNotificationChannelCompat(channelOf(kind))
		return channel != null &&
			channel.importance == NotificationManagerCompat.IMPORTANCE_NONE
	}

	@Synchronized
	fun cancelCategory(context: Context, kind: PushKind) {
		val channel = channelOf(kind)
		dismiss(context) { it.tag == channel }
	}

	fun openChannelSettings(activity: Activity, kind: PushKind): Boolean {
		val channel = Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
			.putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
			.putExtra(Settings.EXTRA_CHANNEL_ID, channelOf(kind))
		return start(activity, listOf(channel) + appNotificationIntents(activity))
	}

	fun openAppNotificationSettings(activity: Activity): Boolean =
		start(activity, appNotificationIntents(activity))

	fun createChannels(context: Context) {
		val manager = context.getSystemService(NotificationManager::class.java)
		val localized = NativeLanguage.localized(context)
		for (channel in channels) {
			manager.createNotificationChannel(
				NotificationChannel(channel.id, localized.getString(channel.name), channel.importance),
			)
		}
	}

	fun renameChannels(context: Context) {
		val manager = context.getSystemService(NotificationManager::class.java)
		val localized = NativeLanguage.localized(context)
		for (channel in channels) {
			val existing = manager.getNotificationChannel(channel.id) ?: continue
			existing.name = localized.getString(channel.name)
			manager.createNotificationChannel(existing)
		}
	}

	fun channelOf(kind: PushKind) = when (kind) {
		PushKind.Message -> MESSAGES_CHANNEL
		PushKind.Tap -> TAPS_CHANNEL
	}

	private fun notify(
		context: Context,
		batch: List<PushDecision.Notify>,
		withdrawn: Set<String>,
	): PostedCard? {
		val decision = batch.maxBy(PushDecision.Notify::timestamp)
		if (!PushSettings.notificationsEnabled(context)) return null
		if (!notificationsPermitted(context)) return null
		if (!PushSettings.categoryEnabled(context, decision.kind)) return null
		createChannels(context)
		val channel = channelOf(decision.kind)
		val id = decision.postedId
		val builder = builder(context, channel)
			.setShowWhen(true)
			.setContentIntent(openIntent(context, id, decision.deeplink))
			.addExtras(Bundle().apply { putString(EXTRA_SENDER_ID, decision.senderId) })
		when (decision.kind) {
			PushKind.Message -> ConversationNotification.post(
				context,
				channel,
				id,
				builder,
				decision,
				batch.map { ConversationLines.Line(it.dedupeKey, it.body, it.timestamp) },
				active(context).firstOrNull { it.tag == channel && it.id == id },
				withdrawn,
			)
			PushKind.Tap -> NotificationManagerCompat.from(context).notify(
				channel,
				id,
				builder
					.setContentTitle(decision.title)
					.setContentText(decision.body)
					.setStyle(NotificationCompat.BigTextStyle().bigText(decision.body))
					.setCategory(NotificationCompat.CATEGORY_SOCIAL)
					.setWhen(decision.timestamp)
					.build(),
			)
		}
		return PostedCard(channel, id)
	}

	private fun builder(context: Context, channel: String): NotificationCompat.Builder =
		NotificationCompat.Builder(context, channel)
			.setSmallIcon(Disguise.current(context).notificationIcon)
			.setColor(ContextCompat.getColor(context, R.color.brand_primary))
			.setAutoCancel(true)
			.setGroup(channel.takeIf { Disguise.isActive(context) })
			.addExtras(Disguise.notificationExtras(context))

	private fun updateHeaders(
		context: Context,
		before: List<StatusBarNotification>,
		posted: Set<PostedCard>,
		removed: Set<PostedCard>,
	) {
		if (!Disguise.isActive(context)) return
		val manager = NotificationManagerCompat.from(context)
		val (headers, cards) = before.partition(::isHeader)
		val shown = cards.mapTo(HashSet(), ::cardOf)
		for (channel in channels) {
			val headerShown = headers.any { it.tag == channel.id }
			when (GroupHeader.after(channel.id, headerShown, shown, posted, removed)) {
				GroupHeader.Post -> manager.notify(channel.id, HEADER_ID, header(context, channel.id))
				GroupHeader.Cancel -> manager.cancel(channel.id, HEADER_ID)
				GroupHeader.Keep -> Unit
			}
		}
	}

	private fun header(context: Context, channel: String): Notification =
		builder(context, channel)
			.setGroupSummary(true)
			.setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
			.setShowWhen(false)
			.setContentIntent(openIntent(context, HEADER_ID, deeplink = null))
			.build()

	private fun isHeader(posted: StatusBarNotification): Boolean =
		posted.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0

	private fun cardOf(posted: StatusBarNotification) = PostedCard(posted.tag, posted.id)

	private fun withdraw(
		context: Context,
		withdrawn: List<PushDecision.DismissNotification>,
		keys: Set<String>,
		settled: Set<PostedCard>,
	): List<PostedCard> {
		val taps = withdrawn.mapTo(HashSet()) { it.tapPostedId }
		return dismiss(context) { it.tag == TAPS_CHANNEL && it.id in taps } + active(context)
			.filter { it.tag == MESSAGES_CHANNEL && cardOf(it) !in settled }
			.filter { ConversationNotification.withdraw(context, it, keys) == Withdrawal.Removed }
			.map(::cardOf)
	}

	private fun openIntent(context: Context, requestCode: Int, deeplink: String?): PendingIntent {
		val intent = Disguise.launchIntent(context)
			.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
			.putExtra(EXTRA_DEEPLINK, deeplink)
		return PendingIntent.getActivity(
			context,
			requestCode,
			intent,
			PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
		)
	}

	private fun appNotificationIntents(activity: Activity): List<Intent> = listOf(
		Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
			.putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName),
		Intent(
			Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
			Uri.fromParts("package", activity.packageName, null),
		),
	)

	private fun start(activity: Activity, intents: List<Intent>): Boolean =
		intents.any { intent -> runCatching { activity.startActivity(intent) }.isSuccess }

	private fun active(context: Context): List<StatusBarNotification> =
		context.getSystemService(NotificationManager::class.java).activeNotifications.toList()

	private fun dismiss(context: Context, matches: (StatusBarNotification) -> Boolean): List<PostedCard> {
		val manager = NotificationManagerCompat.from(context)
		return active(context)
			.filter(matches)
			.map { posted ->
				manager.cancel(posted.tag, posted.id)
				cardOf(posted)
			}
	}

	private class Channel(val id: String, @StringRes val name: Int, val importance: Int)

	private val channels = listOf(
		Channel(MESSAGES_CHANNEL, R.string.push_channel_messages, NotificationManager.IMPORTANCE_HIGH),
		Channel(TAPS_CHANNEL, R.string.push_channel_taps, NotificationManager.IMPORTANCE_DEFAULT),
	)
}
