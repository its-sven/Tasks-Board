/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Dates of tasks whose DTSTART or DUE carry a time zone (TZID).
 *
 * The app creates new date-times in UTC. A UTC value must never be written
 * into a property that keeps its TZID: that is invalid iCalendar and other
 * programs read another time.
 */

import ICAL from 'ical.js'
import { toRaw } from 'vue'

/**
 * A floating ICAL.Time (no zone) from the wall clock fields of a JS date
 *
 * @param {Date} date The date
 * @return {ICAL.Time}
 */
function localWallTime(date) {
	return new ICAL.Time({
		year: date.getFullYear(),
		month: date.getMonth() + 1,
		day: date.getDate(),
		hour: date.getHours(),
		minute: date.getMinutes(),
		second: date.getSeconds(),
		isDate: false,
	})
}

/**
 * The value to store in DTSTART or DUE
 *
 * @param {ICAL.Component} vtodo The task component
 * @param {string} name 'dtstart' or 'due'
 * @param {ICAL.Time} value The new value
 * @return {ICAL.Time} The value in the form that fits the TZID of the property
 */
export function zonedValue(vtodo, name, value) {
	const tzid = toRaw(vtodo).getFirstProperty(name)?.getParameter('tzid')
	const time = toRaw(value)
	if (!tzid || time.isDate || toRaw(time.zone)?.tzid !== 'UTC') {
		return value
	}
	// The app shows times with a TZID with their wall clock time, so keep what was shown
	return localWallTime(time.toJSDate())
}

/**
 * Writes DTSTART or DUE and keeps the property valid
 *
 * @param {ICAL.Component} vtodo The task component
 * @param {string} name 'dtstart' or 'due'
 * @param {ICAL.Time} value The new value
 * @return {ICAL.Time} The stored value
 */
export function writeDate(vtodo, name, value) {
	const stored = zonedValue(vtodo, name, value)
	vtodo.updatePropertyWithValue(name, stored)
	if (stored.isDate) {
		// A date has no time zone
		vtodo.getFirstProperty(name).removeParameter('tzid')
	}
	return stored
}
