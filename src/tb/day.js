/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * The bounds of the current day as timestamps (pure). Comparing numbers is much
 * cheaper than cloning moment objects for every task in every filter.
 */

let bounds = null

/**
 * Computed once and reused until the time leaves that day, so it stays right
 * over midnight while the app is open.
 *
 * @param {number} now The current time (ms)
 * @return {{start: number, tomorrow: number, nextWeek: number}} Local start of today, of tomorrow and of the day in seven days
 */
export function dayBounds(now = Date.now()) {
	const offset = new Date(now).getTimezoneOffset()
	if (!bounds || now < bounds.start || now >= bounds.tomorrow || offset !== bounds.offset) {
		const day = new Date(now)
		day.setHours(0, 0, 0, 0)
		const startOfDay = days => {
			const date = new Date(day)
			date.setDate(date.getDate() + days)
			date.setHours(0, 0, 0, 0)
			return date.getTime()
		}
		bounds = { offset, start: day.getTime(), tomorrow: startOfDay(1), nextWeek: startOfDay(7) }
	}
	return bounds
}

/**
 * The start or due date of a task as timestamp, without copying the moment
 *
 * @param {object} task The task
 * @param {string} date 'start' or 'due'
 * @return {number} Time in ms, NaN without a date
 */
export function timeOf(task, date) {
	return (task['_' + date + 'Moment'] ?? task[date + 'Moment']).valueOf()
}
