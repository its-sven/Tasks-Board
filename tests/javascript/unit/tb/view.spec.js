/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { scrollerHeightMixin, viewMixin } from '../../../../src/tb/view.js'
import { makeCalendar, makeTask } from './helpers.js'

import moment from '@nextcloud/moment'

import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createStore } from 'vuex'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * @param {object} state What the getters return
 * @return {object} A store with the getters the views use
 */
function viewStore(state) {
	return createStore({
		state: () => state,
		getters: {
			searchQuery: s => s.searchQuery,
			filter: s => s.filter,
			sortOrder: () => 'default',
			sortDirection: () => false,
			tbView: s => key => s.views[key] || {},
			tbShowClosed: s => s.showClosed,
		},
	})
}

const View = {
	mixins: [viewMixin],
	template: '<ul><li v-for="task in viewTasks(view.cards)" :key="task.key">{{ task.summary }}</li></ul>',
}

describe('view mixin', () => {
	const calendar = makeCalendar('one')
	makeTask(calendar, { uid: 'open', summary: 'Open' })
	makeTask(calendar, { uid: 'sub', summary: 'Sub', related: 'open' })
	makeTask(calendar, { uid: 'done', summary: 'Done', status: 'COMPLETED', completed: moment('2026-12-01') })

	it('shows the main tasks without the closed ones unless they are shown', async () => {
		const state = { searchQuery: '', filter: { tags: [] }, views: { list: { cards: 'root' } }, showClosed: false }
		const store = viewStore(state)
		const wrapper = mount(View, { props: { calendars: [calendar], viewKey: 'list' }, global: { plugins: [store] } })
		expect(wrapper.findAll('li').map(li => li.text())).toEqual(['Open'])
		expect(wrapper.vm.filtering).toBe(false)

		store.state.showClosed = true
		store.state.views.list = { cards: 'all' }
		await nextTick()
		expect(wrapper.findAll('li').map(li => li.text()).sort()).toEqual(['Done', 'Open', 'Sub'])
	})

	it('knows when a search or a filter is active', () => {
		const state = { searchQuery: '', filter: { tags: ['Work'] }, views: {}, showClosed: false }
		const wrapper = mount(View, { props: { calendars: [calendar], viewKey: 'list' }, global: { plugins: [viewStore(state)] } })
		expect(wrapper.vm.filtering).toBe(true)
	})
})

describe('scroller height mixin', () => {
	const innerHeight = window.innerHeight
	afterEach(() => {
		window.innerHeight = innerHeight
	})

	const Scroller = {
		mixins: [scrollerHeightMixin(16)],
		template: '<div ref="scroller" :style="{ maxHeight }" />',
	}

	it('ends the view above the bottom of the window and follows its size', async () => {
		window.innerHeight = 800
		const wrapper = mount(Scroller, { attachTo: document.body })
		wrapper.vm.$refs.scroller.getBoundingClientRect = () => ({ top: 100 })
		wrapper.vm.updateHeight()
		expect(wrapper.vm.maxHeight).toBe('684px')

		window.innerHeight = 300
		window.dispatchEvent(new Event('resize'))
		expect(wrapper.vm.maxHeight).toBe('240px')
		wrapper.unmount()
	})
})
