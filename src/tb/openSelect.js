/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Puts the cursor into a select that was just shown and opens its list
 * (focus alone does not open it)
 *
 * @param {object|undefined} component Component with a select inside
 */
export function openSelect(component) {
	const input = component?.$el?.querySelector('input')
	input?.focus()
	input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 40, bubbles: true }))
}
