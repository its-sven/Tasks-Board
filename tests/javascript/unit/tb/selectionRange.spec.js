/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import selection, { handleSelectClick } from '../../../../src/tb/store/selection.js'
import { makeCalendar, makeTask } from './helpers.js'
import { describe, expect, it } from 'vitest'
import { createStore } from 'vuex'

const click = (target, extra) => ({ target, preventDefault() {}, ctrlKey: false, metaKey: false, shiftKey: false, ...extra })

describe('Range selection grouped by person', () => {
	it('selects only what lies between the clicked cards when a task is shown twice', () => {
		const calendar = makeCalendar('work')
		const [x, y, z] = ['x', 'y', 'z'].map(uid => makeTask(calendar, { uid }))
		const card = task => `<div data-task-key="${task.key}"></div>`
		// Row of the first person: x, y. Row of the second person: z, x
		document.body.innerHTML = `<main class="app-content"><section>${card(x)}${card(y)}</section><section id="second">${card(z)}${card(x)}</section></main>`
		const store = createStore({
			modules: { tbSelection: { state: () => ({ selected: {}, mode: false, anchor: null }), getters: selection.getters, mutations: selection.mutations } },
			getters: { getSortedCalendars: () => [calendar] },
		})
		const [zCard, xCard] = document.querySelector('#second').children
		handleSelectClick(store, z, click(zCard, { ctrlKey: true }))
		handleSelectClick(store, x, click(xCard, { shiftKey: true }))
		expect(store.getters.tbSelectedTasks.map(task => task.uid).sort()).toEqual(['x', 'z'])
	})
})
