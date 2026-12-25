/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import commentsStore from '../../../../src/tb/store/comments.js'
import { readComments } from '../../../../src/tb/comments.js'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

vi.mock('../../../../src/tb/store/assignment.js', () => ({ requestNotification: vi.fn() }))
vi.mock('@nextcloud/auth', () => ({ getCurrentUser: () => ({ uid: 'olaf', displayName: 'Olaf' }) }))

const { requestNotification } = await import('../../../../src/tb/store/assignment.js')
const context = { dispatch: vi.fn() }
const max = { uid: 'max', label: 'Max' }
const anna = { uid: 'anna', label: 'Anna' }
const olaf = { uid: 'olaf', label: 'Olaf' }

describe('comments with mentions in the store', () => {
	let task

	beforeEach(() => {
		requestNotification.mockClear()
		task = makeTask(makeCalendar('work'), { uid: 'a' })
	})

	it('saves the mentions with a new comment and asks for notifications', async () => {
		await commentsStore.actions.tbAddComment(context, { task, text: 'Hi @Max', mentions: [max, anna] })
		expect(readComments(task.vtodo)[0].mentions).toEqual([max])
		expect(requestNotification).toHaveBeenCalledWith('comment', task, { commentId: readComments(task.vtodo)[0].id })
	})

	it('tells only the newly mentioned after a change, not oneself', async () => {
		const comment = await commentsStore.actions.tbAddComment(context, { task, text: 'Hi @Max', mentions: [max] })
		requestNotification.mockClear()
		await commentsStore.actions.tbEditComment(context, { task, id: comment.id, text: 'Hi @Max, @Anna and @Olaf', mentions: [max, anna, olaf] })
		expect(requestNotification).toHaveBeenCalledWith('mention', task, { commentId: comment.id, persons: ['anna'] })
		requestNotification.mockClear()
		await commentsStore.actions.tbEditComment(context, { task, id: comment.id, text: 'Hello @Max and @Anna', mentions: [max, anna, olaf] })
		expect(requestNotification).not.toHaveBeenCalled()
	})
})
