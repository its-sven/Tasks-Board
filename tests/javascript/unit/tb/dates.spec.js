/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { fieldDate, isOverdue, shortDate, shortFormat } from '../../../../src/tb/dates.js'

import moment from '@nextcloud/moment'
import { describe, expect, it } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

describe('short dates', () => {
	it('drops the year from the numeric format of the locale', () => {
		expect(shortFormat('DD.MM.YYYY')).toBe('DD.MM.')
		expect(shortFormat('MM/DD/YYYY')).toBe('MM/DD')
		expect(shortFormat('DD/MM/YYYY')).toBe('DD/MM')
		expect(shortFormat('YYYY-MM-DD')).toBe('MM-DD')
		expect(shortFormat('D. M. YYYY')).toBe('D. M.')
	})

	it('keeps a two-digit year on request', () => {
		expect(shortFormat('DD.MM.YYYY', true)).toBe('DD.MM.YY')
		expect(shortFormat('MM/DD/YYYY', true)).toBe('MM/DD/YY')
	})

	it('formats valid dates only', () => {
		expect(shortDate(moment.invalid())).toBe('')
		expect(shortDate(null)).toBe('')
		const value = moment('2026-10-24', 'YYYY-MM-DD')
		expect(shortDate(value)).toBe(value.format(shortFormat(moment.localeData().longDateFormat('L'))))
	})
})

describe('overdue', () => {
	const calendar = makeCalendar('od')
	const now = moment('2026-12-07 10:30', 'YYYY-MM-DD HH:mm')

	it('counts all-day tasks from the next day on', () => {
		expect(isOverdue(makeTask(calendar, { uid: 'od1', due: now.clone() }), now)).toBe(false)
		expect(isOverdue(makeTask(calendar, { uid: 'od2', due: now.clone().subtract(1, 'day') }), now)).toBe(true)
	})

	it('counts tasks with a time from that minute on', () => {
		const at = time => makeTask(calendar, { uid: 'od-' + time, lines: ['DUE:' + now.clone().set({ hour: time.slice(0, 2), minute: time.slice(2) }).utc().format('YYYYMMDD[T]HHmmss[Z]')] })
		expect(isOverdue(at('0900'), now)).toBe(true)
		expect(isOverdue(at('1100'), now)).toBe(false)
	})

	it('never counts closed tasks or tasks without a due date', () => {
		expect(isOverdue(makeTask(calendar, { uid: 'od3', due: now.clone().subtract(3, 'days'), status: 'COMPLETED', completed: now }), now)).toBe(false)
		expect(isOverdue(makeTask(calendar, { uid: 'od4', due: now.clone().subtract(3, 'days'), status: 'CANCELLED' }), now)).toBe(false)
		expect(isOverdue(makeTask(calendar, { uid: 'od5' }), now)).toBe(false)
	})
})

describe('date in a named field', () => {
	const now = moment('2026-10-24 15:00')

	it('says today and tomorrow, otherwise the date', () => {
		expect(fieldDate(moment('2026-10-24 08:00'), true, now)).toBe('Today')
		expect(fieldDate(moment('2026-10-25 23:00'), true, now)).toBe('Tomorrow')
		const later = moment('2026-10-27 08:00')
		expect(fieldDate(later, true, now)).toBe(later.format('ll'))
		const before = moment('2026-10-23 23:59')
		expect(fieldDate(before, true, now)).toBe(before.format('ll'))
	})

	it('adds the time unless all day, nothing without a date', () => {
		const value = moment('2026-10-24 18:30')
		expect(fieldDate(value, false, now)).toBe('Today, ' + value.format('LT'))
		expect(fieldDate(moment.invalid())).toBe('')
		expect(fieldDate(null)).toBe('')
	})
})
