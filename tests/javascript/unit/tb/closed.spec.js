/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { loadCompletedTasks } from '../../../../src/tb/closed.js'
import calendars from '../../../../src/store/calendars.js'
import { findVTODObyState } from '../../../../src/store/cdav-requests.js'
import { makeCalendar } from './helpers.js'

import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/store/cdav-requests.js', () => ({ findVTODObyState: vi.fn() }))
vi.mock('../../../../src/services/cdav.js', () => ({ default: {} }))

const vtodo = (uid, related) => ({
	data: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tasks Board//test//EN', 'BEGIN:VTODO', 'UID:' + uid, 'SUMMARY:' + uid,
		'STATUS:COMPLETED', 'COMPLETED:20261201T080000Z', ...(related ? ['RELATED-TO:' + related] : []), 'END:VTODO', 'END:VCALENDAR', ''].join('\r\n'),
})

/**
 * @param {object} calendar The calendar
 * @param {object} data The action arguments
 * @return {Promise}
 */
function runAction(calendar, data) {
	const context = {
		commit: vi.fn(),
		getters: { getTasksByParent: () => [], getTaskByUid: () => undefined },
	}
	return calendars.actions.getTasksFromCalendar(context, { calendar, ...data })
}

describe('completed tasks', () => {
	it('marks a list as loaded only when all its completed tasks were loaded', async () => {
		const calendar = makeCalendar('work', { loadedCompleted: false })
		findVTODObyState.mockResolvedValueOnce([vtodo('child', 'parent')])
		await runAction(calendar, { completed: true, related: 'parent' })
		// Opening a task loads only its completed subtasks: the list still misses the others
		expect(calendar.loadedCompleted).toBe(false)

		findVTODObyState.mockResolvedValueOnce([vtodo('done')])
		await runAction(calendar, { completed: true, related: null })
		expect(calendar.loadedCompleted).toBe(true)
	})

	it('loads each list once, also when asked again while it loads', async () => {
		let finish
		const dispatch = vi.fn(() => Promise.resolve())
		dispatch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
		const store = { dispatch }
		const open = makeCalendar('open', { loadedCompleted: false })
		const loaded = makeCalendar('loaded', { loadedCompleted: true })

		const first = loadCompletedTasks(store, [open, loaded, null])
		const second = loadCompletedTasks(store, [open])
		expect(dispatch).toHaveBeenCalledTimes(1)
		expect(dispatch).toHaveBeenCalledWith('getTasksFromCalendar', { calendar: open, completed: true, related: null })

		finish()
		await Promise.all([first, second])
		// Finished requests are forgotten, so a list that still misses them is asked again
		await loadCompletedTasks(store, [open])
		expect(dispatch).toHaveBeenCalledTimes(2)
	})
})
