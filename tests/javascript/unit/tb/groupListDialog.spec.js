/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import TbGroupListDialog from '../../../../src/tb/components/TbGroupListDialog.vue'

import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const options = [{ id: 't', displayName: 'Board', isTeam: true }, { id: 'g', displayName: 'Youth', isTeam: false }]
const NcSelect = {
	data: () => ({ options }),
	template: '<div><div v-for="option in options" :key="option.id" class="option"><slot name="option" v-bind="option" /></div></div>',
}

/** @return {object} The dialog with its select showing two results */
const dialog = () => mount(TbGroupListDialog, {
	global: {
		mocks: { $store: { getters: { isCalendarNameUsed: () => false } } },
		stubs: { NcDialog: { props: ['name'], template: '<div><h2>{{ name }}</h2><slot /></div>' }, NcSelect, NcTextField: true, NcCheckboxRadioSwitch: true, Colorpicker: true },
	},
})

afterEach(() => {
	delete window.OC
	vi.restoreAllMocks()
})

describe('TbGroupListDialog', () => {
	it('tells groups and teams apart by name, not only by the icon', () => {
		window.OC = { appswebroots: { circles: '/apps/circles' } }
		const wrapper = dialog()
		expect(wrapper.find('h2').text()).toBe('New list for a group or team')
		expect(wrapper.findAll('.option').map(option => option.text().replace(/\s+/g, ' '))).toEqual(['Board Team', 'Youth Group'])
		expect(wrapper.find('label').text()).toBe('Group or team')
	})

	it('stays as it was without the Teams app', () => {
		window.OC = { appswebroots: {} }
		const wrapper = dialog()
		expect(wrapper.find('h2').text()).toBe('New list for a group')
		expect(wrapper.find('label').text()).toBe('Group')
		expect(wrapper.find('.tb-group-list__option-kind').exists()).toBe(false)
	})

	it('closes with Escape in a field, but leaves an open result list to the select', async () => {
		window.OC = { appswebroots: {} }
		const wrapper = dialog()
		const form = wrapper.find('.tb-group-list__form')
		const select = document.createElement('div')
		select.className = 'vs--open'
		form.element.append(select)
		select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		expect(wrapper.emitted('close')).toBeUndefined()
		await form.trigger('keydown.esc')
		expect(wrapper.emitted('close')).toHaveLength(1)
	})
})
