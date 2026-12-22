/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { nextOccurrence } from '../../../../src/tb/recurrence.js'

import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'

const date = value => ICAL.Time.fromDateString(value)
const time = value => ICAL.Time.fromDateTimeString(value)
const rule = value => ICAL.Recur.fromString(value)

describe('series with UNTIL', () => {
	it.each([
		'FREQ=WEEKLY;UNTIL=20271231',
		'FREQ=WEEKLY;UNTIL=20271231T000000Z',
	])('finds the next date with %s', (value) => {
		expect(nextOccurrence(rule(value), date('2026-12-21')).toString()).toBe('2026-12-28')
		expect(nextOccurrence(rule(value), time('2026-12-21T09:00:00')).toString()).toBe('2026-12-28T09:00:00')
	})

	it('includes the last date and ends after it', () => {
		const until = rule('FREQ=WEEKLY;UNTIL=20261228')
		expect(nextOccurrence(until, date('2026-12-21')).toString()).toBe('2026-12-28')
		expect(nextOccurrence(until, date('2026-12-28'))).toBe(null)
	})

	it('compares a time with UNTIL as instant', () => {
		const next = new Date(2026, 11, 28, 9, 0)
		const at = offset => rule('FREQ=WEEKLY;UNTIL=' + ICAL.Time.fromJSDate(new Date(next.getTime() + offset), true).toICALString())
		expect(nextOccurrence(at(0), time('2026-12-21T09:00:00'))).not.toBe(null)
		expect(nextOccurrence(at(-60000), time('2026-12-21T09:00:00'))).toBe(null)
	})
})
