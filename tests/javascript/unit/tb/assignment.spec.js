/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import tbAssignment, { tbAssignmentPlugin } from '../../../../src/tb/store/assignment.js'
import { assigneesOf, writeAssignees } from '../../../../src/tb/assignee.js'
import Requests from '../../../../src/services/requests.js'

import { describe, expect, it, vi } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

vi.mock('@nextcloud/auth', async original => ({ ...await original(), getCurrentUser: () => ({ uid: 'me', displayName: 'Me' }) }))
vi.mock('../../../../src/services/requests.js', () => ({ default: { get: vi.fn(), post: vi.fn(async () => ({ data: { data: {} } })) } }))

/**
 * @return {object} A minimal store context of the module
 */
function context() {
	const state = { assignees: {} }
	const commit = (type, payload) => tbAssignment.mutations[type](state, payload)
	return { state, commit }
}

describe('assignment - persons of a list', () => {
	it('loads them once, and again after an error', async () => {
		const ctx = context()
		const calendar = { id: 'work' }
		const anna = { uid: 'anna', displayName: 'Anna' }
		Requests.get.mockRejectedValueOnce(new Error('offline'))
		vi.spyOn(console, 'error').mockImplementation(() => {})
		expect(await tbAssignment.actions.loadTbAssignees(ctx, { calendar })).toEqual([])
		expect(ctx.state.assignees.work.failed).toBe(true)

		Requests.get.mockResolvedValueOnce({ data: { data: [anna] } })
		expect(await tbAssignment.actions.loadTbAssignees(ctx, { calendar })).toEqual([anna])
		expect(await tbAssignment.actions.loadTbAssignees(ctx, { calendar })).toEqual([anna])
		expect(Requests.get).toHaveBeenCalledTimes(2)

		// A later error keeps the persons already known
		Requests.get.mockRejectedValueOnce(new Error('offline'))
		expect(await tbAssignment.actions.loadTbAssignees(ctx, { calendar, force: true })).toEqual([anna])
	})
})

describe('assignment - changing the persons', () => {
	const max = { uid: 'max', displayName: 'Max' }
	const anna = { uid: 'anna', displayName: 'Anna' }
	const setup = () => {
		Requests.post.mockClear()
		const task = makeTask(makeCalendar('work'), { uid: 't1' })
		const dispatch = vi.fn(async () => {})
		const commit = (type, payload) => tbAssignment.mutations[type]({}, payload)
		return { task, dispatch, set: people => tbAssignment.actions.setTbAssignees({ commit, dispatch }, { task, people }) }
	}

	it('saves once per change and keeps the others', async () => {
		const { task, dispatch, set } = setup()
		await set([max])
		await set([max, anna])
		expect(assigneesOf(task).map(person => person.uid)).toEqual(['max', 'anna'])
		await set([anna])
		expect(assigneesOf(task).map(person => person.uid)).toEqual(['anna'])
		expect(dispatch.mock.calls.map(call => call[0])).toEqual(['updateTask', 'updateTask', 'updateTask'])
	})

	it('names only the new persons to the server', async () => {
		const { set } = setup()
		await set([max])
		await set([max, anna])
		await set([anna])
		expect(Requests.post.mock.calls.map(call => [call[1].type, call[1].persons])).toEqual([['assigned', ['max']], ['assigned', ['anna']], ['assigned', []]])
	})

	it('does nothing if the persons stay the same', async () => {
		const { dispatch, set } = setup()
		await set([max, anna])
		dispatch.mockClear()
		await set([anna, max])
		expect(dispatch).not.toHaveBeenCalled()
	})
})

describe('assignment - a task is completed', () => {
	const person = (uid, assignedBy) => ({ uid, displayName: uid, assignedBy })

	/**
	 * Completes a task as "me" and saves it
	 *
	 * @param {Array} people The assigned persons
	 * @param {Array|null} parentPeople The persons of a completed main task (null: no main task)
	 * @return {Promise<string[]>} Types of the requests to the server
	 */
	async function complete(people, parentPeople = null) {
		Requests.post.mockClear()
		const task = makeTask(makeCalendar('work'), { uid: 't1' })
		task._tbAssignees = writeAssignees(task.vtodo, people)
		let parent = null
		if (parentPeople) {
			task.related = 'main'
			parent = { completed: true, _tbAssignees: parentPeople }
		}
		const listeners = {}
		tbAssignmentPlugin({
			getters: { getParentTask: () => parent },
			subscribe: listener => { listeners.mutation = listener },
			subscribeAction: ({ after }) => { listeners.after = after },
		})
		task.complete = 100
		listeners.mutation({ type: 'setComplete', payload: { task } })
		listeners.after({ type: 'updateTask', payload: task })
		await Promise.resolve()
		return Requests.post.mock.calls.map(call => call[1].type)
	}

	it('tells the server when others share or assigned the task', async () => {
		expect(await complete([person('me', 'boss')])).toEqual(['completed'])
		expect(await complete([person('me', 'me'), person('anna', 'me')])).toEqual(['completed'])
		// Nobody to tell, but the notification of the assigned person is obsolete
		expect(await complete([person('anna', 'me')])).toEqual(['completed'])
	})

	it('leaves a subtask to the notification of its main task', async () => {
		const shared = [person('me', 'boss'), person('anna', 'boss')]
		expect(await complete(shared, shared)).toEqual([])
	})

	it('still reports a subtask with nobody to tell, so its old notifications are removed', async () => {
		expect(await complete([person('anna', 'me')], [person('anna', 'me')])).toEqual(['completed'])
		expect(await complete([person('anna', 'me')], [])).toEqual(['completed'])
	})

	it('stays quiet for tasks of my own', async () => {
		expect(await complete([person('me', 'me')])).toEqual([])
		expect(await complete([])).toEqual([])
	})
})
