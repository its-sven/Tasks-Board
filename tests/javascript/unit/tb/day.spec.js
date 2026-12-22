/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import moment from '@nextcloud/moment'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { isTaskInList } from '../../../../src/store/storeHelper.js'
import { dayBounds } from '../../../../src/tb/day.js'
import { startsInFuture } from '../../../../src/tb/waiting.js'

/**
 * @param {string|null} start Start date
 * @param {string|null} due Due date
 * @return {object} A task as the filters see it
 */
function task(start, due) {
	const date = value => value ? moment(value) : moment(undefined, 'YYYYMMDDTHHmmssZ')
	return {
		calendar: { id: 'a' },
		closed: false,
		tags: [],
		subTasks: {},
		get startMoment() { return date(start).clone() },
		get dueMoment() { return date(due).clone() },
	}
}

/**
 * @param {object} t The task
 * @return {string[]} Which of the day filters take the task
 */
const filters = t => ['current', 'today', 'week'].filter(id => isTaskInList(t, id))

describe('dayBounds', () => {
	afterEach(() => vi.useRealTimers())

	it('moves on at midnight while the app is open', () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2026, 11, 22, 23, 59, 30))
		const tomorrow = task('2026-12-23', null)
		const nextWeek = task(null, '2026-12-29')
		expect(filters(tomorrow)).toEqual(['week'])
		expect(filters(nextWeek)).toEqual(['current'])
		expect(startsInFuture(tomorrow)).toBe(true)
		vi.setSystemTime(new Date(2026, 11, 23, 0, 0, 30))
		expect(filters(tomorrow)).toEqual(['current', 'today', 'week'])
		expect(filters(nextWeek)).toEqual(['current', 'week'])
		expect(startsInFuture(tomorrow)).toBe(false)
	})

	it('agrees with the calendar days across daylight saving changes', () => {
		for (const day of ['2027-03-27', '2027-03-28', '2026-10-25', '2026-10-31', '2026-12-31']) {
			const now = moment(day).hour(12).valueOf()
			const { start, tomorrow, nextWeek } = dayBounds(now)
			expect(start).toBe(moment(day).startOf('day').valueOf())
			expect(tomorrow).toBe(moment(day).startOf('day').add(1, 'day').valueOf())
			expect(nextWeek).toBe(moment(day).startOf('day').add(7, 'days').valueOf())
		}
	})

	it('treats tasks without dates as before', () => {
		expect(filters(task(null, null))).toEqual(['current'])
		expect(startsInFuture(task(null, null))).toBe(false)
		expect(filters(task('2099-01-01', null))).toEqual([])
		expect(filters(task('2099-01-01', '2000-01-01'))).toEqual(['current', 'today', 'week'])
	})

	it('compares with a given time, not only with today', () => {
		const t = task('2030-05-02', null)
		expect(startsInFuture(t, moment('2030-05-01T23:00:00'))).toBe(true)
		expect(startsInFuture(t, moment('2030-05-02T00:00:00'))).toBe(false)
	})
})
