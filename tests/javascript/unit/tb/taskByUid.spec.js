/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'
import { computed, reactive } from 'vue'

import tasks from '../../../../src/store/tasks.js'

describe('getTaskByUid', () => {
	const lists = () => reactive([{ tasks: { a: { uid: 'a' } } }, { tasks: { b: { uid: 'b' } } }])
	const lookup = calendars => tasks.getters.getTaskByUid({}, { getTaskCalendars: calendars })

	it('finds a task in any list', () => {
		const byUid = lookup(lists())
		expect(byUid('b')?.uid).toBe('b')
		expect(byUid('missing')).toBe(null)
		expect(byUid('constructor')).toBe(null)
		expect(byUid(null)).toBe(null)
	})

	it('updates a computed value when a missing task is added', () => {
		const calendars = lists()
		const byUid = lookup(calendars)
		const found = computed(() => byUid('c')?.uid ?? null)
		expect(found.value).toBe(null)
		calendars[1].tasks.c = { uid: 'c' }
		expect(found.value).toBe('c')
	})
})
