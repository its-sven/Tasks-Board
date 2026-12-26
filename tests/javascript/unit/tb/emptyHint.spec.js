/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import TbEmptyHint from '../../../../src/tb/components/TbEmptyHint.vue'

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'

const list = (state = {}) => ({ tbTasksLoaded: true, loadedCompleted: false, ...state })

const task = (title, subTasks = {}) => ({ subTasks, matches: query => title.includes(query) })

/**
 * @param {object} props Properties of the hint
 * @param {string} searchQuery The current search
 * @return {string} The text of the hint, empty without one
 */
const hint = (props, searchQuery = '') => mount(TbEmptyHint, {
	props: { calendars: [list()], tasks: [], ...props },
	global: { mocks: { $store: { state: { tasks: { searchQuery, filter: { tags: [] } } } } } },
}).text()

describe('TbEmptyHint', () => {
	it('says that there are no open tasks', () => {
		expect(hint()).toBe('No open tasks')
	})

	it('stays quiet while tasks are still on the way', () => {
		expect(hint({ calendars: [] })).toBe('')
		expect(hint({ calendars: [list(), list({ tbTasksLoaded: false })] })).toBe('')
	})

	it('stays quiet when a task shows up', () => {
		expect(hint({ tasks: [task('Invoice')] })).toBe('')
	})

	it('speaks up when the search hides every task', () => {
		expect(hint({ tasks: [task('Invoice')] }, 'club')).toBe('No tasks')
		expect(hint({ tasks: [task('Invoice', { a: task('club') })] }, 'club')).toBe('')
	})

	it('waits for the completed tasks in "Completed"', () => {
		expect(hint({ collectionId: 'completed' })).toBe('')
		expect(hint({ collectionId: 'completed', calendars: [list({ loadedCompleted: true })] })).toBe('No tasks')
	})
})
