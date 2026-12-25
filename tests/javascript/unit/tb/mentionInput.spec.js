/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import TbMentionInput from '../../../../src/tb/components/TbMentionInput.vue'

import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'

const people = [{ uid: 'anna', displayName: 'Anna' }, { uid: 'max', displayName: 'Max' }]
let wrapper = null

/** @return {object} A comment field that keeps its own text, like the form around it */
function field() {
	wrapper = mount(TbMentionInput, {
		attachTo: document.body,
		props: {
			modelValue: '',
			people,
			'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value }),
		},
		attrs: { 'aria-label': 'New comment' },
		global: { stubs: { TbAvatar: true } },
	})
	return wrapper
}

/** @param {string} text What is in the field after typing, the cursor at the end */
async function type(text) {
	const input = wrapper.find('textarea')
	input.element.value = text
	input.element.setSelectionRange(text.length, text.length)
	await input.trigger('input')
}

const options = () => wrapper.findAll('[role="option"]')
const key = (name, extra = {}) => wrapper.find('textarea').trigger('keydown', { key: name, ...extra })

afterEach(() => wrapper?.unmount())

describe('TbMentionInput', () => {
	it('offers the persons of the list after an @, labelled for screen readers', async () => {
		field()
		expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
		await type('Hi @')
		expect(options().map(option => option.text())).toEqual(['Anna', 'Max'])
		const input = wrapper.find('textarea')
		const list = wrapper.find('[role="listbox"]')
		expect(list.attributes('aria-label')).toBeTruthy()
		expect(input.attributes('aria-label')).toBe('New comment')
		expect(input.attributes('aria-controls')).toBe(list.attributes('id'))
		expect(input.attributes('aria-activedescendant')).toBe(options()[0].attributes('id'))
		expect(wrapper.find('[role="status"]').text()).toContain('2')
		expect(wrapper.emitted('requestPeople')).toBeTruthy()
	})

	it('is used with the arrow keys and Enter', async () => {
		field()
		await type('Hi @')
		await key('ArrowDown')
		expect(options()[1].attributes('aria-selected')).toBe('true')
		await key('ArrowDown')
		await key('ArrowUp')
		await key('Enter')
		expect(wrapper.props('modelValue')).toBe('Hi @Max ')
		expect(wrapper.emitted('mention')).toEqual([[{ uid: 'max', label: 'Max' }]])
		expect(options()).toHaveLength(0)
	})

	it('takes a click or tap without losing the focus', async () => {
		field()
		await type('@an')
		const down = new MouseEvent('mousedown', { cancelable: true, bubbles: true })
		options()[0].element.dispatchEvent(down)
		expect(down.defaultPrevented).toBe(true)
		await options()[0].trigger('click')
		expect(wrapper.props('modelValue')).toBe('@Anna ')
	})

	it('closes with Escape, and only then lets Escape through', async () => {
		field()
		await type('@')
		await key('Escape')
		expect(options()).toHaveLength(0)
		expect(wrapper.emitted('escape')).toBeUndefined()
		await type('@a')
		expect(options()).toHaveLength(0)
		await key('Escape')
		expect(wrapper.emitted('escape')).toHaveLength(1)
	})

	it('leaves Ctrl+Enter and Enter without a list alone', async () => {
		field()
		await type('@')
		const send = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, cancelable: true, bubbles: true })
		wrapper.find('textarea').element.dispatchEvent(send)
		expect(wrapper.emitted('mention')).toBeUndefined()
		await type('mail anna@')
		expect(options()).toHaveLength(0)
		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true })
		wrapper.find('textarea').element.dispatchEvent(enter)
		expect(enter.defaultPrevented).toBe(false)
	})

	it('closes when the field is left', async () => {
		field()
		await type('@')
		await wrapper.find('textarea').trigger('blur')
		expect(options()).toHaveLength(0)
	})
})
