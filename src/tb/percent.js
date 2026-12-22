/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * @param {*} value Any value of the progress bar or of a task
 * @return {number} Whole percent between 0 and 100
 */
export function clampPercent(value) {
	const percent = Math.round(Number(value))
	return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0
}

/** Step the progress bar snaps to with mouse, touch and keyboard */
export const PERCENT_STEP = 5

/**
 * @param {*} value Position of the progress bar
 * @return {number} The nearest step between 0 and 100
 */
export function snapPercent(value) {
	return clampPercent(Math.round(clampPercent(value) / PERCENT_STEP) * PERCENT_STEP)
}

/**
 * The value a key moves to. A value between two steps goes to the next step
 * in that direction.
 *
 * @param {number} value The value shown
 * @param {string} key KeyboardEvent.key
 * @return {number|null} The new value, null for other keys
 */
export function stepPercent(value, key) {
	const percent = clampPercent(value)
	const up = (by) => clampPercent((Math.floor(percent / PERCENT_STEP) + by) * PERCENT_STEP)
	const down = (by) => clampPercent((Math.ceil(percent / PERCENT_STEP) - by) * PERCENT_STEP)
	switch (key) {
	case 'ArrowRight':
	case 'ArrowUp':
		return up(1)
	case 'ArrowLeft':
	case 'ArrowDown':
		return down(1)
	case 'PageUp':
		return up(4)
	case 'PageDown':
		return down(4)
	case 'Home':
		return 0
	case 'End':
		return 100
	default:
		return null
	}
}
