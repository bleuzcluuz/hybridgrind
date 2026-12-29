package org.opengrind.push

data class PostedCard(val channel: String?, val id: Int)

enum class GroupHeader {
	Post,
	Cancel,
	Keep,
	;

	companion object {
		fun after(
			channel: String,
			headerShown: Boolean,
			shown: Set<PostedCard>,
			posted: Set<PostedCard>,
			removed: Set<PostedCard>,
		): GroupHeader {
			val empty = (shown + posted - removed).none { it.channel == channel }
			return when {
				headerShown -> if (empty) Cancel else Keep
				!empty && posted.any { it.channel == channel } -> Post
				else -> Keep
			}
		}
	}
}
