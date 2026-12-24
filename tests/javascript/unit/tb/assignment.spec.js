/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import tbAssignment from '../../../../src/tb/store/assignment.js'
import { assigneesOf } from '../../../../src/tb/assignee.js'
import Requests from '../../../../src/services/requests.js'

import { describe, expect, it, vi } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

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

	it('does not notify the first person again when another one is added', async () => {
		const { set } = setup()
		await set([max])
		expect(Requests.post.mock.calls.map(call => call[1].type)).toEqual(['assigned'])
		await set([max, anna])
		expect(Requests.post).toHaveBeenCalledTimes(1)
	})

	it('does nothing if the persons stay the same', async () => {
		const { dispatch, set } = setup()
		await set([max, anna])
		dispatch.mockClear()
		await set([anna, max])
		expect(dispatch).not.toHaveBeenCalled()
	})
})
