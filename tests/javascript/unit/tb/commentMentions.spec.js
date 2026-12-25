/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import TbComments from '../../../../src/tb/components/TbComments.vue'

import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const people = [{ uid: 'max', displayName: 'Max' }]

/** @return {object} The comments of a task with one comment that mentions Max */
function comments() {
	const store = {
		getters: { tbAssigneesFor: () => people },
		dispatch: vi.fn(() => Promise.resolve()),
	}
	const task = {
		key: 'a',
		calendar: { id: 'work' },
		_tbComments: [{ id: 'c1', text: 'Hi @Max', mentions: [{ uid: 'max', label: 'Max' }], author: 'olaf', own: true }],
	}
	const wrapper = mount(TbComments, {
		props: { task },
		global: { mocks: { $store: store }, stubs: { TbAvatar: true, NcActions: true } },
	})
	return { wrapper, store, task }
}

describe('mentions in TbComments', () => {
	it('highlights the mentioned person', () => {
		const { wrapper } = comments()
		expect(wrapper.find('.tb-comments__text .tb-mention').text()).toBe('@Max')
	})

	it('loads the persons of the list and saves who was chosen', async () => {
		const { wrapper, store, task } = comments()
		const input = wrapper.find('.tb-comments__new textarea')
		input.element.value = '@'
		input.element.setSelectionRange(1, 1)
		await input.trigger('input')
		expect(store.dispatch).toHaveBeenCalledWith('loadTbAssignees', { calendar: task.calendar })
		await wrapper.find('[role="option"]').trigger('click')
		await wrapper.find('.tb-comments__new').trigger('submit')
		await flushPromises()
		expect(store.dispatch).toHaveBeenCalledWith('tbAddComment', { task, text: '@Max', mentions: [{ uid: 'max', label: 'Max' }] })
	})
})
