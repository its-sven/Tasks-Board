/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Moving a repeating task on to its next date when it is completed.
 */

import ICAL from 'ical.js'
import { toRaw } from 'vue'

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
