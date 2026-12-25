/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import TbFollowUpBadge from '../../../../src/tb/components/TbFollowUpBadge.vue'
import TbHoverCard from '../../../../src/tb/components/TbHoverCard.vue'
import { SHOW_DELAY } from '../../../../src/tb/hover.js'

import moment from '@nextcloud/moment'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createStore } from 'vuex'

import { makeCalendar, makeTask } from './helpers.js'

const wrappers = []

const setup = ({ readOnly = false, prefs = {}, predecessors = [], comments = [] } = {}) => {
	const calendar = makeCalendar('followup-' + wrappers.length, { readOnly })
	const task = makeTask(calendar, { uid: 'offer', summary: 'Offer', tags: ['waiting'], followUp: moment().subtract(1, 'days') })
	task._tbComments = comments.map((text, index) => ({ id: String(index), text, author: '', created: null }))
	const store = createStore({
		getters: {
			tbPrefs: () => prefs,
			getTaskCalendars: () => [calendar],
			tbPredecessors: () => () => predecessors.map(name => ({ task: makeTask(calendar, { uid: name, summary: name }), type: 'FINISHTOSTART', gap: null })),
			tbSuccessors: () => () => [],
			tbNeeds: () => () => [],
			tbNeededBy: () => () => [],
		},
	})
	const global = { plugins: [store], mocks: { $route: { params: {} } } }
	const list = mount({
		render: () => h('div', { 'data-task-key': task.key }, [h(TbFollowUpBadge, { task })]),
	}, { global, attachTo: document.body })
	const card = mount(TbHoverCard, { global, attachTo: document.body })
	wrappers.push(list, card)
	const anchor = list.element.querySelector('[data-tb-preview="followUp"]')
	return { list, task, anchor, focusable: () => anchor.querySelector('button:not([disabled])') || anchor }
}

const cardText = () => document.querySelector('.tb-hover')?.textContent || ''

describe('follow-up preview of the list badge', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		window.matchMedia = query => ({ matches: query === '(hover: hover)', addEventListener() {}, removeEventListener() {} })
	})
	afterEach(() => {
		wrappers.splice(0).forEach(wrapper => wrapper.unmount())
		document.body.innerHTML = ''
		vi.useRealTimers()
	})

	it('opens after the usual rest of the pointer, with date, time and what it waits for', async () => {
		const { anchor } = setup({ predecessors: ['Quote from the supplier'] })
		expect(anchor).not.toBeNull()
		anchor.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
		await vi.advanceTimersByTimeAsync(SHOW_DELAY - 1)
		expect(cardText()).toBe('')
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toContain(moment().hour(8).minute(0).format('LT'))
		expect(cardText()).toContain('Waits for')
		expect(cardText()).toContain('Quote from the supplier')
	})

	it('shows the newest comment, where the reason is usually noted', async () => {
		const { focusable } = setup({ comments: ['They send it next week', 'Older note'] })
		focusable().focus()
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toContain('They send it next week')
		expect(cardText()).not.toContain('Older note')
	})

	it('opens on keyboard focus, describes the focused button and closes with Escape', async () => {
		const { focusable } = setup()
		const button = focusable()
		button.focus()
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toContain('Follow-up reached')
		expect(button.getAttribute('aria-describedby')).toBe('tb-hover-card')
		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toBe('')
		expect(button.getAttribute('aria-describedby')).toBeNull()
	})

	it('gives way to the menu when the badge is activated', async () => {
		const { focusable } = setup()
		focusable().focus()
		await vi.advanceTimersByTimeAsync(1)
		focusable().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toBe('')
	})

	it('can be reached with the keyboard in a read-only list', async () => {
		const { anchor } = setup({ readOnly: true })
		expect(anchor.getAttribute('tabindex')).toBe('0')
		anchor.focus()
		await vi.advanceTimersByTimeAsync(1)
		expect(cardText()).toContain('Follow-up reached')
	})

	it('keeps the native title instead where there is no preview', () => {
		const on = setup()
		expect(on.anchor.querySelector('[title]')).toBeNull()
		const off = setup({ prefs: { hoverPreview: false } })
		expect(off.anchor.querySelector('[title]')).not.toBeNull()
		window.matchMedia = () => ({ matches: false })
		const touch = setup()
		expect(touch.anchor.querySelector('[title]')).not.toBeNull()
		expect(touch.anchor.getAttribute('tabindex')).toBeNull()
	})
})
