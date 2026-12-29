package org.opengrind.push

import org.junit.Assert.assertEquals
import org.junit.Test

class GroupHeaderTest {
	private val first = PostedCard("taps", 1)
	private val second = PostedCard("taps", 2)
	private val message = PostedCard("messages", 1)

	private fun after(
		headerShown: Boolean,
		shown: Set<PostedCard> = emptySet(),
		posted: Set<PostedCard> = emptySet(),
		removed: Set<PostedCard> = emptySet(),
	) = GroupHeader.after("taps", headerShown, shown, posted, removed)

	@Test
	fun `the first card brings the header`() {
		assertEquals(GroupHeader.Post, after(headerShown = false, posted = setOf(first)))
	}

	@Test
	fun `later cards join the header already shown`() {
		assertEquals(
			GroupHeader.Keep,
			after(headerShown = true, shown = setOf(first), posted = setOf(second)),
		)
	}

	@Test
	fun `removing one of two cards keeps the header`() {
		assertEquals(
			GroupHeader.Keep,
			after(headerShown = true, shown = setOf(first, second), removed = setOf(first)),
		)
	}

	@Test
	fun `removing every card cancels the header`() {
		assertEquals(
			GroupHeader.Cancel,
			after(headerShown = true, shown = setOf(first, second), removed = setOf(first, second)),
		)
	}

	@Test
	fun `a card posted while the last one is removed keeps the header`() {
		assertEquals(
			GroupHeader.Keep,
			after(headerShown = true, shown = setOf(first), posted = setOf(second), removed = setOf(first)),
		)
	}

	@Test
	fun `a card posted and removed in one go brings no header`() {
		assertEquals(
			GroupHeader.Keep,
			after(headerShown = false, posted = setOf(first), removed = setOf(first)),
		)
	}

	@Test
	fun `a message never cancels the header of a tap Android has not listed yet`() {
		assertEquals(GroupHeader.Keep, after(headerShown = false, posted = setOf(message)))
	}

	@Test
	fun `cards shown without a header get none until one is posted`() {
		assertEquals(
			GroupHeader.Keep,
			after(headerShown = false, shown = setOf(first, second), removed = setOf(first)),
		)
	}
}
