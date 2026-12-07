/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { patchViews, settingPatchJson, viewsPatch } from '../../../../src/tb/board.js'
import tbBoard from '../../../../src/tb/store/board.js'
import Requests from '../../../../src/services/requests.js'

import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/services/requests.js', () => ({ default: { post: vi.fn() } }))

/**
 * @param {object} getters The getters of the context
 * @return {object} A store context that remembers the committed settings
 */
function context(getters) {
	const committed = []
	return { getters, committed, commit: (type, payload) => committed.push(payload) }
}

describe('settings - changes merged on the server', () => {
	it('sends only what changed, per list or collection', () => {
		expect(viewsPatch('calendar:work', { mode: 'board', boardLanes: 'priority' })).toEqual({
			'*': { mode: 'board' },
			'calendar:work': { boardLanes: 'priority' },
		})
		expect(viewsPatch(null, { boardLanes: 'priority' })).toEqual({})
		const views = { '*': { mode: 'list' }, 'calendar:work': { cards: 'all' } }
		expect(patchViews(views, 'calendar:work', { mode: 'table', boardLanes: 'none' })).toEqual({
			'*': { mode: 'table' },
			'calendar:work': { cards: 'all', boardLanes: 'none' },
		})
	})

	it('sends removed values as null', () => {
		expect(JSON.parse(settingPatchJson({ 'calendar:work': { targetCalendarId: undefined, cards: 'root' }, listStyle: undefined })))
			.toEqual({ 'calendar:work': { targetCalendarId: null, cards: 'root' }, listStyle: null })
	})

	it('takes what the server merged, but only the answer to the last change', async () => {
		const ctx = context({ tbPrefs: { notifyDue: true, listStyle: 'compact' } })
		let answerFirst
		Requests.post.mockReturnValueOnce(new Promise(resolve => { answerFirst = resolve }))
		Requests.post.mockResolvedValueOnce({ data: { data: { value: '{"notifyDue":false,"hiddenLists":["other"],"listStyle":"comfortable"}' } } })

		const first = tbBoard.actions.setTbPrefs(ctx, { notifyDue: false })
		const second = tbBoard.actions.setTbPrefs(ctx, { listStyle: 'comfortable' })
		await second
		answerFirst({ data: { data: { value: '{"notifyDue":false}' } } })
		await first

		expect(Requests.post.mock.calls[0][0]).toContain('/api/v1/board/settings/tbPrefs')
		expect(Requests.post.mock.calls[0][1]).toEqual({ patch: '{"notifyDue":false}' })
		expect(Requests.post.mock.calls[1][1]).toEqual({ patch: '{"listStyle":"comfortable"}' })
		// Right away, then the merged value from the server (with the change of another window)
		const last = ctx.committed.at(-1)
		expect(ctx.committed).toHaveLength(3)
		expect(last.type).toBe('tbPrefs')
		expect(last.value).toMatchObject({ notifyDue: false, hiddenLists: ['other'], listStyle: 'comfortable' })
	})

	it('keeps the change in the window when the server cannot be reached', async () => {
		const ctx = context({ tbViews: {} })
		vi.spyOn(console, 'error').mockImplementation(() => {})
		Requests.post.mockRejectedValueOnce(new Error('offline'))
		await tbBoard.actions.setTbView(ctx, { key: 'calendar:work', patch: { boardLanes: 'priority' } })
		expect(ctx.committed).toEqual([{ type: 'tbViews', value: { 'calendar:work': { boardLanes: 'priority' } } }])
		expect(Requests.post.mock.calls.at(-1)[1]).toEqual({ patch: '{"calendar:work":{"boardLanes":"priority"}}' })
	})
})
