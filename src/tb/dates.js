/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Date helpers: short dates in the format of the user's locale, derived from
 * its numeric date format (L): 24.10. in German, 10/24 in English, 10-24 for
 * ISO; and the one rule for overdue tasks.
 */

import { tbt } from './l10n.js'

import moment from '@nextcloud/moment'

/**
 * @param {string} format A numeric moment date format like DD.MM.YYYY
 * @param {boolean} withYear Keep a two-digit year
 * @return {string} The format for day and month (and year)
 */
export function shortFormat(format, withYear = false) {
	if (withYear) {
		return format.replace(/Y{4}/, 'YY')
	}
	return format
		.replace(/Y+/, '')
		.replace(/^[^DM]+/, '')
		.replace(/[^DM.]+$/, '')
}

/**
 * @param {moment.Moment} value The date
 * @param {boolean} withYear Show a two-digit year
 * @return {string} Day and month in the user's locale ('' for an invalid date)
 */
export function shortDate(value, withYear = false) {
	if (!value || !value.isValid()) {
		return ''
	}
	const locale = moment.localeData(value.locale())
	return value.format(shortFormat(locale.longDateFormat('L'), withYear))
}

/**
 * The date in a field that already has a name in front: Today, Tomorrow or the long date
 *
 * @param {moment.Moment} value The date
 * @param {boolean} allDay Without the time
 * @param {moment.Moment} now The current time
 * @return {string} '' for an invalid date
 */
export function fieldDate(value, allDay = false, now = moment()) {
	if (!value || !value.isValid()) {
		return ''
	}
	const days = value.clone().startOf('day').diff(now.clone().startOf('day'), 'days', true)
	const day = { 0: tbt('Today'), 1: tbt('Tomorrow') }[Math.round(days)] ?? value.format('ll')
	return allDay ? day : day + ', ' + value.format('LT')
}

/**
 * Overdue: an open task whose due date has passed. With a time it is overdue
 * from that minute on, an all-day task from the next day on.
 *
 * @param {object} task The task
 * @param {moment.Moment} now The current time
 * @return {boolean}
 */
export function isOverdue(task, now = moment()) {
	if (task.closed) {
		return false
	}
	// Without copying the moment: a copy has to check its validity again
	const due = task._dueMoment ?? task.dueMoment
	if (!due?.isValid()) {
		return false
	}
	return task.allDay ? due.isBefore(now, 'day') : due.isBefore(now)
}

/**
 * Quick choices for the due date (table menu, selection bar): days from today, null = none
 *
 * @return {Array<{days: (number|null), label: string}>}
 */
export function dueChoices() {
	return [
		{ days: 0, label: tbt('Today') },
		{ days: 1, label: tbt('Tomorrow') },
		{ days: 7, label: tbt('In one week') },
		{ days: null, label: tbt('No due date') },
	]
}
