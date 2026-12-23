/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Task from '../../../../src/models/task.js'
import store from '../../../../src/store/tasks.js'

import { beforeEach, describe, expect, it, vi } from 'vitest'

// The real query builder runs, only the request is replaced
const calendar = { id: 'list', tasks: {}, dav: { calendarQuery: vi.fn() } }

/**
 * @param {Function} answer (uid of the parent) => subtasks on the server
 */
function server(answer) {
	calendar.dav.calendarQuery.mockImplementation(async ([query]) => {
		const [completed, related] = query.children[0].children
		// Asked for completed ones only once
		return completed.children ? [] : answer(related.children[0].value)
	})
}

/**
 * @param {string} uid The UID
 * @param {string[]} lines More lines of the VTODO
 * @return {string}
 */
const vtodo = (uid, lines = []) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test', 'BEGIN:VTODO', 'UID:' + uid,
	...lines, 'END:VTODO', 'END:VCALENDAR'].join('\r\n')

const done = ['RELATED-TO:parent', 'STATUS:COMPLETED', 'COMPLETED:20261201T100000Z']

describe('deleting a task with subtasks that are not loaded', () => {
	let order
	let parent
	let context

	beforeEach(() => {
		order = []
		calendar.tasks = {}
		parent = new Task(vtodo('parent'), calendar)
		parent.dav = { url: '/parent.ics', delete: vi.fn(async () => order.push('parent')) }
		const commit = (name, data) => {
			if (name === 'addTaskToParent') {
				data.parent.subTasks[data.task.uid] = data.task
			}
		}
		context = { commit, state: { deletedTasks: {} }, getters: { getTaskByUid: () => undefined } }
		context.dispatch = vi.fn((name, data) => name === 'deleteTask' ? store.actions.deleteTask(context, data) : undefined)
	})

	const child = (remove) => ({ url: '/child.ics', data: vtodo('child', done), delete: remove })

	it('deletes them first', async () => {
		server(uid => uid === 'parent' ? [child(async () => order.push('child'))] : [])
		await store.actions.deleteTask(context, { task: parent })
		expect(order).toEqual(['child', 'parent'])
	})

	it('keeps the task when the server cannot be asked', async () => {
		calendar.dav.calendarQuery.mockRejectedValue(new Error('offline'))
		vi.spyOn(console, 'debug').mockImplementation(() => {})
		expect(await store.actions.deleteTask(context, { task: parent })).toBe(false)
		expect(parent.dav.delete).not.toHaveBeenCalled()
	})

	it('keeps the task when a subtask cannot be deleted', async () => {
		server(uid => uid === 'parent' ? [child(() => Promise.reject(new Error('no')))] : [])
		vi.spyOn(console, 'debug').mockImplementation(() => {})
		await store.actions.deleteTask(context, { task: parent })
		expect(parent.dav.delete).not.toHaveBeenCalled()
	})
})
