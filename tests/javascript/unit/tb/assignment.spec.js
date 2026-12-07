/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import tbAssignment from '../../../../src/tb/store/assignment.js'
import Requests from '../../../../src/services/requests.js'

import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/services/requests.js', () => ({ default: { get: vi.fn() } }))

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
