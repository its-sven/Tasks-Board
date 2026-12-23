/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Task from '../../../../src/models/task.js'
import store from '../../../../src/store/tasks.js'

import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'

describe('completing a repeating task', () => {
	it('only saves the task itself', async () => {
		const task = new Task(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test', 'BEGIN:VTODO', 'UID:series',
			'DUE;VALUE=DATE:20261221', 'RRULE:FREQ=WEEKLY', 'END:VTODO', 'END:VCALENDAR'].join('\r\n'), {})
		const context = { dispatch: vi.fn(), commit: vi.fn(), getters: {} }
		await store.actions.handleRecurringTaskCompletion(context, { task })
		expect(context.dispatch.mock.calls).toEqual([['updateTask', task]])
		expect(task.due.toString()).toBe('2026-12-28')
	})

	it('counts down a task as it is in the store', async () => {
		const task = reactive(new Task(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test', 'BEGIN:VTODO', 'UID:series',
			'DTSTART;VALUE=DATE:20261221', 'DUE;VALUE=DATE:20261221', 'RRULE:FREQ=WEEKLY;COUNT=2',
			'END:VTODO', 'END:VCALENDAR'].join('\r\n'), {}))
		const context = { dispatch: vi.fn(), commit: vi.fn(), getters: {} }
		await store.actions.handleRecurringTaskCompletion(context, { task })
		expect(context.dispatch).toHaveBeenCalledWith('updateTask', task)
	})
})
