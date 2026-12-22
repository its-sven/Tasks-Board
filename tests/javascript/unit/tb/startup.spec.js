/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { applyTogether, MAX_HOLD } from '../../../../src/tb/startup.js'

describe('applyTogether', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	/**
	 * @param {object} batch The batch
	 * @param {string[]} shown Where to note the list once it may be shown
	 * @param {string} id The list
	 */
	const arrive = (batch, shown, id) => batch.ready(id).then(() => shown.push(id))

	it('shows the first list at once and the others together', async () => {
		const batch = applyTogether(3)
		const shown = []
		arrive(batch, shown, 'b')
		arrive(batch, shown, 'a')
		await vi.advanceTimersByTimeAsync(10)
		expect(shown).toEqual(['b'])
		arrive(batch, shown, 'c')
		await vi.advanceTimersByTimeAsync(0)
		expect(shown).toEqual(['b', 'a', 'c'])
		expect(vi.getTimerCount()).toBe(0)
	})

	it('does not wait for a slow list for longer than the limit', async () => {
		const batch = applyTogether(3)
		const shown = []
		arrive(batch, shown, 'a')
		arrive(batch, shown, 'b')
		await vi.advanceTimersByTimeAsync(MAX_HOLD)
		expect(shown).toEqual(['a', 'b'])
		arrive(batch, shown, 'c')
		await vi.advanceTimersByTimeAsync(0)
		expect(shown).toEqual(['a', 'b', 'c'])
	})

	it('does not wait for a list that failed, and counts each list once', async () => {
		const batch = applyTogether(3)
		const shown = []
		arrive(batch, shown, 'a')
		batch.done('a')
		arrive(batch, shown, 'b')
		await vi.advanceTimersByTimeAsync(10)
		expect(shown).toEqual(['a'])
		batch.done('c')
		await vi.advanceTimersByTimeAsync(0)
		expect(shown).toEqual(['a', 'b'])
	})

	it('leaves no timer behind with a single list', async () => {
		const shown = []
		arrive(applyTogether(1), shown, 'a')
		await vi.advanceTimersByTimeAsync(0)
		expect(shown).toEqual(['a'])
		expect(vi.getTimerCount()).toBe(0)
	})
})
