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

import moment from '@nextcloud/moment'
import ICAL from 'ical.js'
import { toRaw } from 'vue'

const ICAL_FORMAT = 'YYYYMMDDTHHmmssZ'

/**
 * The time zone of a value, if its definition is known (VTIMEZONE)
 *
 * @param {ICAL.Time} time The value
 * @return {ICAL.Timezone|null} Null for UTC, floating and unknown zones
 */
export function zoneOf(time) {
	const zone = toRaw(toRaw(time)?.zone)
	return zone && zone.tzid !== 'UTC' && zone.tzid !== 'floating' && zone.component ? zone : null
}

/**
 * A moment in the time of the user for a DTSTART or DUE value. Values with an
 * unknown time zone keep their wall clock time.
 *
 * @param {ICAL.Time|null} time The value
 * @return {object} The moment, invalid without a value
 */
export function dateMoment(time) {
	const zone = time && !time.isDate ? zoneOf(time) : null
	if (!zone) {
		return moment(time, ICAL_FORMAT)
	}
	const value = toRaw(time).clone()
	value.zone = zone
	return moment(value.toJSDate())
}

/**
 * The wall clock time in a zone for an instant
 *
 * @param {Date} date The instant
 * @param {ICAL.Timezone} zone The zone
 * @return {ICAL.Time}
 */
export function zoneWallTime(date, zone) {
	const utc = ICAL.Time.fromJSDate(date, true)
	// Try the offsets before and after, so hours around a DST change come out right
	for (const shift of [-1, 1]) {
		const probe = utc.clone()
		probe.adjust(shift, 0, 0, 0)
		probe.zone = zone
		const value = utc.clone()
		value.zone = zone
		value.adjust(0, 0, 0, probe.utcOffset())
		if (value.toJSDate().getTime() === date.getTime()) {
			return value
		}
	}
	return utc.convertToZone(zone)
}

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
	const component = toRaw(vtodo)
	const property = component.getFirstProperty(name)
	const tzid = property?.getParameter('tzid')
	const time = toRaw(value)
	const form = toRaw(time.zone)?.tzid
	if (!tzid || time.isDate || (form !== 'UTC' && form !== 'floating')) {
		return value
	}
	// The same test as when reading: the zone of the stored value, or its definition in the file
	const zone = zoneOf(property.getFirstValue()) || component.parent?.getTimeZoneByID(tzid)
	if (form === 'floating') {
		// Wall clock time in that zone already
		if (!zone) {
			return value
		}
		const zoned = time.clone()
		zoned.zone = zone
		return zoned
	}
	// Without the definition, the time is shown and kept as wall clock time
	return zone ? zoneWallTime(time.toJSDate(), zone) : localWallTime(time.toJSDate())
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
