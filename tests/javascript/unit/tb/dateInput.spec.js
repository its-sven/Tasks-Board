/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import TbDateInput from '../../../../src/tb/components/TbDateInput.vue'

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const task = { key: 'a' }

/** @return {object} A mounted date field */
function field() {
	return mount(TbDateInput, { props: { value: '2026-12-30', context: task } })
}

/**
 * What a browser does while a date is typed: key, new complete value, change
 *
 * @param {object} wrapper The mounted field
 * @param {string} value The value the browser reports
 */
async function type(wrapper, value) {
	await wrapper.trigger('keydown', { key: '1' })
	wrapper.element.value = value
	await wrapper.trigger('change')
}

describe('TbDateInput', () => {
	it('does not save while a date is being typed', async () => {
		const wrapper = field()
		await type(wrapper, '2026-01-30')
		await type(wrapper, '2026-01-15')
		expect(wrapper.emitted('commit')).toBeUndefined()
	})

	it('saves on Enter', async () => {
		const wrapper = field()
		await type(wrapper, '2027-01-15')
		await wrapper.trigger('keydown', { key: 'Enter' })
		await wrapper.trigger('blur')
		expect(wrapper.emitted('commit')).toEqual([['2027-01-15', task]])
	})

	it('saves when the field is left or removed', async () => {
		const left = field()
		await type(left, '2027-01-15')
		await left.trigger('blur')
		expect(left.emitted('commit')).toEqual([['2027-01-15', task]])

		const onCommit = vi.fn()
		const removed = mount(TbDateInput, { props: { value: '2026-12-30', context: task, onCommit } })
		await type(removed, '2027-01-16')
		removed.unmount()
		expect(onCommit).toHaveBeenCalledWith('2027-01-16', task)
	})

	it('saves a choice from the calendar right away', async () => {
		const wrapper = field()
		await wrapper.trigger('pointerdown')
		wrapper.element.value = '2027-02-01'
		await wrapper.trigger('change')
		expect(wrapper.emitted('commit')).toEqual([['2027-02-01', task]])
	})

	it('discards on Esc', async () => {
		const wrapper = field()
		await type(wrapper, '2027-01-15')
		await wrapper.trigger('keydown', { key: 'Escape' })
		await wrapper.trigger('blur')
		expect(wrapper.emitted('commit')).toBeUndefined()
		expect(wrapper.emitted('cancel')).toHaveLength(1)
	})

	it('ignores a year that is not complete yet and an empty field', async () => {
		const wrapper = field()
		await type(wrapper, '0202-01-15')
		await wrapper.trigger('blur')
		await type(wrapper, '')
		await wrapper.trigger('blur')
		expect(wrapper.emitted('commit')).toBeUndefined()
	})
})
