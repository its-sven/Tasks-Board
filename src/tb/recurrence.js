/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Moving a repeating task on to its next date when it is completed.
 */

import { mapRecurrenceRuleValueToRecurrenceRuleObject } from '../models/recurrenceRule.js'

import { RecurValue } from '@nextcloud/calendar-js'
import ICAL from 'ical.js'
import { toRaw } from 'vue'
import { zoneOf } from './zones.js'

/**
 * Whether a date lies behind the end of the series
 *
 * @param {ICAL.Time} time The date, as wall clock time
 * @param {ICAL.Time|null} until UNTIL of the rule
 * @param {ICAL.Timezone|null} zone Zone of the wall clock time, null for local time
 * @return {boolean}
 */
function isAfterEnd(time, until, zone) {
	if (!until) {
		return false
	}
	if (until.isDate || time.isDate) {
		const day = value => value.year * 10000 + value.month * 100 + value.day
		return day(time) > day(until)
	}
	if (toRaw(until.zone)?.tzid !== 'UTC') {
		return time.compare(until) > 0
	}
	const value = time.clone()
	if (zone) {
		value.zone = zone
	}
	return value.toJSDate().getTime() > until.toJSDate().getTime()
}

/**
 * The first date of the rule after the given one
 *
 * The iterator of ICAL.js cannot compare the floating dates used here with an
 * UNTIL in UTC, so the end of the series is checked separately.
 *
 * @param {ICAL.Recur} rule The rule
 * @param {ICAL.Time} anchor Floating date or date-time of the current instance
 * @param {ICAL.Timezone|null} [zone] Zone of the anchor, null for local time
 * @return {ICAL.Time|null} Null when the series is over
 */
export function nextOccurrence(rule, anchor, zone = null) {
	const endless = rule.clone()
	endless.until = null
	endless.count = null
	const iterator = endless.iterator(anchor)
	let next = iterator.next()
	while (next && next.compare(anchor) <= 0) {
		next = iterator.next()
	}
	return next && !isAfterEnd(next, rule.until, zone) ? next : null
}

/**
 * The rule of a task as it is stored now
 *
 * @param {object} task The task
 * @return {ICAL.Recur|null}
 */
export function storedRule(task) {
	return toRaw(task.vtodo).getFirstPropertyValue('rrule')?.clone() || null
}

/**
 * Takes one instance off a series with COUNT, which counts what is left
 * including the current instance
 *
 * @param {object} task The task
 */
export function countDown(task) {
	const rule = storedRule(task)
	if (!rule?.count) {
		return
	}
	rule.count -= 1
	// setValue, a change of the value object alone does not reach the file
	toRaw(task.vtodo).getFirstProperty('rrule').setValue(rule)
	// toRaw: ICAL.js does not know its own zones behind a reactive proxy
	const date = toRaw(task.start || task.due)?.toJSDate()
	task._recurrenceRule = mapRecurrenceRuleValueToRecurrenceRuleObject(RecurValue.fromICALJs(rule), date)
}

/**
 * The wall clock time of a DTSTART or DUE value as floating time: in its own
 * time zone, values in UTC in the time of the user
 *
 * @param {ICAL.Time} value The stored value
 * @return {ICAL.Time}
 */
function wallTime(value) {
	const raw = toRaw(value)
	const local = toRaw(raw.zone)?.tzid === 'UTC' ? raw.toJSDate() : null
	return new ICAL.Time(local
		? {
			year: local.getFullYear(),
			month: local.getMonth() + 1,
			day: local.getDate(),
			hour: local.getHours(),
			minute: local.getMinutes(),
			second: local.getSeconds(),
			isDate: false,
		}
		: { year: raw.year, month: raw.month, day: raw.day, hour: raw.hour, minute: raw.minute, second: raw.second, isDate: raw.isDate })
}

/**
 * @param {ICAL.Time} time A floating time
 * @return {number} Its fields as milliseconds, without any summer time
 */
const wallMillis = time => Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second)

/**
 * A stored value moved on the calendar, in the same form and time zone
 *
 * @param {ICAL.Time} value The stored value
 * @param {number} millis Distance in wall clock time
 * @return {ICAL.Time}
 */
function moved(value, millis) {
	const wall = wallTime(value)
	const date = new Date(wallMillis(wall) + millis)
	const fields = {
		year: date.getUTCFullYear(),
		month: date.getUTCMonth() + 1,
		day: date.getUTCDate(),
		hour: date.getUTCHours(),
		minute: date.getUTCMinutes(),
		second: date.getUTCSeconds(),
	}
	if (toRaw(toRaw(value).zone)?.tzid === 'UTC') {
		return ICAL.Time.fromJSDate(new Date(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute, fields.second), true)
	}
	const result = toRaw(value).clone()
	Object.assign(result, value.isDate ? { year: fields.year, month: fields.month, day: fields.day } : fields)
	return result
}

/**
 * Moves a repeating task to its next date. The rule starts from DTSTART, or
 * from DUE without a start; both move by the same distance.
 *
 * @param {object} task The task
 * @return {boolean} False when the series is over and the task stays where it is
 */
export function advanceSeries(task) {
	const rule = storedRule(task)
	if (!rule || (rule.count !== null && rule.count <= 1)) {
		return false
	}
	const { start, due } = task
	const first = start || due
	const anchor = wallTime(first)
	const next = nextOccurrence(rule, anchor, zoneOf(first))
	if (!next) {
		return false
	}
	const distance = wallMillis(next) - wallMillis(anchor)
	// Due first: a start behind the due date is not valid, not even in between
	if (due) {
		task.due = moved(due, distance)
	}
	if (start) {
		task.start = moved(start, distance)
	}
	countDown(task)
	return true
}
