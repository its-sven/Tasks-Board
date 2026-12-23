/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { reloadFromServer } from '../../../../src/tb/replace.js'
import { actionFailed, discard, isUnsaved, retry, saved, saveFailed } from '../../../../src/tb/unsaved.js'

import { showError } from '@nextcloud/dialogs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(() => ({ hideToast: vi.fn() })),
	TOAST_PERMANENT_TIMEOUT: -1,
}))
vi.mock('../../../../src/tb/replace.js', () => ({ reloadFromServer: vi.fn() }))

/**
 * @param {string} key The key
 * @return {object} A task as far as the module needs it
 */
function task(key) {
	return { key, uid: key, summary: 'Task ' + key, conflict: false, calendar: { tasks: {} } }
}

const context = { dispatch: vi.fn() }

/** @return {HTMLElement} The content of the message shown last */
const notice = () => showError.mock.calls.at(-1)[0]

describe('unsaved changes', () => {
	const one = task('1')
	const two = task('2')

	beforeEach(() => {
		vi.useFakeTimers()
		vi.clearAllMocks()
	})

	afterEach(() => {
		saved(one)
		saved(two)
		vi.runAllTimers()
		vi.useRealTimers()
	})

	it('shows one message for any number of failed saves', () => {
		saveFailed(context, one)
		saveFailed(context, two)
		saveFailed(context, one)
		vi.runAllTimers()
		expect(showError).toHaveBeenCalledTimes(1)
		expect(notice().querySelector('p').textContent).toContain('2 tasks')
		expect(isUnsaved(one)).toBe(true)
	})

	it('sends the changes again', async () => {
		saveFailed(context, one)
		context.dispatch.mockImplementationOnce((name, item) => saved(item))
		await retry()
		expect(context.dispatch).toHaveBeenCalledWith('updateTask', one)
		expect(isUnsaved(one)).toBe(false)
	})

	it('loads the server version on discard, and keeps the change without a server', async () => {
		saveFailed(context, one)
		saveFailed(context, two)
		vi.spyOn(console, 'error').mockImplementationOnce(() => {})
		reloadFromServer.mockResolvedValueOnce().mockRejectedValueOnce(new Error('offline'))
		await discard()
		expect(isUnsaved(one)).toBe(false)
		expect(isUnsaved(two)).toBe(true)
	})

	it('offers no second try after a conflict', () => {
		saveFailed(context, { ...one, conflict: 'etag' })
		vi.runAllTimers()
		expect([...notice().querySelectorAll('button')].map(button => button.textContent)).toEqual(['Discard changes'])
	})

	it('keeps the change when a live update replaced the task in the meantime', async () => {
		const current = task('1')
		const edited = { ...one, conflict: 'etag', calendar: { tasks: { 1: current } } }
		saveFailed(context, edited)
		vi.runAllTimers()
		expect(notice().textContent).not.toContain('Try again')
		await retry()
		expect(context.dispatch).toHaveBeenCalledWith('updateTask', edited)
		reloadFromServer.mockResolvedValueOnce()
		await discard()
		expect(reloadFromServer).toHaveBeenCalledWith(context, current)
		expect(isUnsaved(one)).toBe(false)
	})

	it('reports failed deletions once', () => {
		actionFailed('delete')
		actionFailed('delete')
		actionFailed('delete')
		vi.runAllTimers()
		expect(showError).toHaveBeenCalledTimes(1)
		expect(showError.mock.calls[0][0]).toBe('3 tasks could not be deleted.')
	})
})
