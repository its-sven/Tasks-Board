/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Task from '../../../../src/models/task.js'

import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'

export const NEW_YORK = [
	'BEGIN:VTIMEZONE', 'TZID:America/New_York',
	'BEGIN:STANDARD', 'DTSTART:19701101T020000', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
	'BEGIN:DAYLIGHT', 'DTSTART:19700308T020000', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
	'END:VTIMEZONE',
]

/**
 * @param {string[]} lines Lines of the VTODO
 * @param {string[]} [before] Lines before the VTODO, for example a VTIMEZONE
 * @return {Task}
 */
function task(lines, before = []) {
	return reactive(new Task(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test', ...before,
		'BEGIN:VTODO', 'UID:zones', ...lines, 'END:VTODO', 'END:VCALENDAR'].join('\r\n'), {}))
}

/**
 * @param {Task} item The task
 * @param {string} name Property name
 * @return {string} The line as it goes to the server
 */
function line(item, name) {
	return ICAL.stringify(item.jCal).split('\r\n').find(entry => entry.startsWith(name))
}

/**
 * @param {Date} date The instant
 * @return {ICAL.Time} A UTC value like the store creates it
 */
const utc = date => ICAL.Time.fromJSDate(date, true)

/**
 * @param {Date} date The instant
 * @return {string} Its wall clock time here, as iCalendar value
 */
function wall(date) {
	const pad = number => String(number).padStart(2, '0')
	return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`
}

describe('dates with a TZID', () => {
	const date = new Date(2026, 11, 23, 20, 0)

	it.each(['Europe/Berlin', 'America/New_York'])('never writes a UTC value next to TZID=%s', (tzid) => {
		const item = task([`DTSTART;TZID=${tzid}:20261222T200000`, `DUE;TZID=${tzid}:20261222T200000`])
		item.due = utc(date)
		item.start = utc(date)
		expect(line(item, 'DUE')).toBe(`DUE;TZID=${tzid}:${wall(date)}`)
		expect(line(item, 'DTSTART')).toBe(`DTSTART;TZID=${tzid}:${wall(date)}`)
		// What is read back is what was set
		expect(item.dueMoment.toDate()).toEqual(date)
	})

	it('shows a time of another zone as the same instant', () => {
		const item = task(['DTSTART;TZID=America/New_York:20261222T200000', 'DUE;TZID=America/New_York:20261223T200000'], NEW_YORK)
		expect(item.dueMoment.toDate()).toEqual(new Date(Date.UTC(2026, 11, 24, 1, 0)))
		expect(item.startMoment.toDate()).toEqual(new Date(Date.UTC(2026, 11, 23, 1, 0)))
	})

	it('writes into the zone of the property and reads the same instant back', () => {
		const item = task(['DTSTART;TZID=America/New_York:20261222T200000', 'DUE;TZID=America/New_York:20261223T200000'], NEW_YORK)
		item.due = utc(item.dueMoment.add(1, 'day').toDate())
		expect(line(item, 'DUE')).toBe('DUE;TZID=America/New_York:20261224T200000')
		expect(item.dueMoment.toDate()).toEqual(new Date(Date.UTC(2026, 11, 25, 1, 0)))
		// Read again, as after a reload
		const reloaded = reactive(new Task(ICAL.stringify(item.jCal), {}))
		expect(reloaded.dueMoment.toDate()).toEqual(item.dueMoment.toDate())
	})

	it('is right around a change of summer time', () => {
		const item = task(['DUE;TZID=America/New_York:20270301T120000'], NEW_YORK)
		// One hour before the clocks in New York jump from 2:00 to 3:00
		for (const hour of [6, 7, 8]) {
			const instant = new Date(Date.UTC(2027, 2, 14, hour, 30))
			item.due = utc(instant)
			expect(item.dueMoment.toDate()).toEqual(instant)
		}
	})

	it('writes a date without TZID', () => {
		const item = task(['DUE;TZID=America/New_York:20261222T200000'], NEW_YORK)
		item.due = ICAL.Time.fromDateString('2026-12-29')
		expect(line(item, 'DUE')).toBe('DUE;VALUE=DATE:20261229')
		expect(item.allDay).toBe(true)
	})

	it('keeps UTC values without TZID', () => {
		const item = task(['DUE:20261222T150000Z'])
		item.due = utc(new Date(Date.UTC(2026, 11, 23, 15, 0)))
		expect(line(item, 'DUE')).toBe('DUE:20261223T150000Z')
	})
})
