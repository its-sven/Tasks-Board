/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showPendingDeletions } from '../../../../src/tb/deletion.js'

import { showUndo } from '@nextcloud/dialogs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@nextcloud/dialogs', () => ({ showUndo: vi.fn(() => ({ hideToast: vi.fn() })), TOAST_PERMANENT_TIMEOUT: -1 }))

describe('pending deletions', () => {
	it('keeps one message with "Undo" for all of them', () => {
		vi.useFakeTimers()
		const one = { key: '1', summary: 'One' }
		const two = { key: '2', summary: 'Two' }
		const context = { state: { deletedTasks: { 1: one } }, dispatch: vi.fn() }
		const show = () => {
			showPendingDeletions(context)
			vi.runAllTimers()
		}
		show()
		expect(showUndo.mock.calls[0][0]).toContain('One')
		context.state.deletedTasks[2] = two
		show()
		show()
		expect(showUndo).toHaveBeenCalledTimes(2)
		showUndo.mock.calls[1][1]()
		expect(context.dispatch.mock.calls).toEqual([['clearTaskDeletion', one], ['clearTaskDeletion', two]])
		context.state.deletedTasks = {}
		show()
		expect(showUndo).toHaveBeenCalledTimes(2)
		expect(showUndo.mock.results[1].value.hideToast).toHaveBeenCalled()
		vi.useRealTimers()
	})
})
