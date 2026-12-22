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
