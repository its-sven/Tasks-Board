/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import moment from '@nextcloud/moment'
import { describe, expect, it, vi } from 'vitest'

import collections from '../../../../src/store/collections.js'
import { countCollections } from '../../../../src/tb/counts.js'
import Task from '../../../../src/models/task.js'

vi.mock('@nextcloud/auth', () => ({ getCurrentUser: () => ({ uid: 'me' }) }))

const IDS = ['all', 'completed', 'current', 'starred', 'assigned', 'waiting', 'followup', 'today', 'week']

/**
 * @param {object} calendar The list
 * @param {string} uid The UID
 * @param {string[]} lines Further properties
 * @return {Task}
 */
function task(calendar, uid, ...lines) {
	const t = new Task(['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VTODO', `UID:${uid}`, `SUMMARY:${uid}`, ...lines, 'END:VTODO', 'END:VCALENDAR'].join('\n'), calendar)
	calendar.tasks[uid] = t
	return t
}

/** @return {Array} Two lists with tasks in every kind of state */
function lists() {
	const a = { id: 'a', tasks: {} }
	const b = { id: 'b', tasks: {} }
	task(a, 'open')
	task(a, 'done', 'COMPLETED:20200101T100000Z', 'STATUS:COMPLETED')
	task(a, 'high', 'PRIORITY:1', 'CATEGORIES:Verein')
	task(a, 'today', 'DUE;VALUE=DATE:' + moment().format('YYYYMMDD'))
	task(a, 'later', 'DTSTART;VALUE=DATE:20990101')
	const parent = task(b, 'parent')
	parent.subTasks.child = task(b, 'child', 'RELATED-TO:parent', 'CATEGORIES:Fest')
	task(b, 'waits', 'CATEGORIES:waiting')
	return [a, b]
}

describe('countCollections', () => {
	for (const [name, searchQuery, filter] of [
		['without search', '', { tags: [] }],
		['with a search', 'child', { tags: [] }],
		['with a tag filter', '', { tags: ['Verein'] }],
	]) {
		it(`counts like the getter per collection ${name}`, () => {
			const calendars = lists()
			const get = collections.getters.getCollectionCount({}, { getTaskCalendars: calendars }, { tasks: { searchQuery, filter } })
			const expected = Object.fromEntries(IDS.map(id => [id, get(id)]))
			expect(countCollections(calendars, IDS, { searchQuery, filter })).toEqual(expected)
		})
	}

	it('counts something', () => {
		const counts = countCollections(lists(), IDS)
		expect(counts.all).toBe(7)
		expect(counts.completed).toBe(1)
		expect(counts.starred).toBe(1)
		expect(counts.waiting).toBeGreaterThan(0)
	})
})
