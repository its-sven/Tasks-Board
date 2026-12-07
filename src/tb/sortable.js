/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Undoing the DOM change of SortableJS after a drop. The store change renders
 * the new order; sortablejs-vue3 renders fragments with text anchors, so the
 * moved element has to be back in its old place first, or Vue gets lost.
 */

/**
 * Remembers where an element was when dragging starts (SortableJS "choose")
 *
 * @param {Element} item The dragged element
 * @return {{item: Element, parent: Node, next: Node}}
 */
export function dragOrigin(item) {
	return { item, parent: item.parentNode, next: item.nextSibling }
}

/**
 * Puts a dropped element back where it was
 *
 * @param {object|null} origin From dragOrigin()
 * @param {Element} item The dropped element
 * @param {object} options Options
 * @param {boolean} options.removeOtherwise Without a matching origin, remove the element (Vue renders it again)
 */
export function restoreDragged(origin, item, { removeOtherwise = true } = {}) {
	if (origin && origin.item === item && origin.parent) {
		origin.parent.insertBefore(item, origin.next && origin.next.parentNode === origin.parent ? origin.next : null)
	} else if (removeOtherwise) {
		item.parentNode?.removeChild(item)
	}
}
