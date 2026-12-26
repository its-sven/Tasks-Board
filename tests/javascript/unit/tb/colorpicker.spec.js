/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Colorpicker from '../../../../src/components/AppNavigation/Colorpicker.vue'

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

describe('Colorpicker', () => {
	it('can be used with the keyboard', async () => {
		const wrapper = mount(Colorpicker, { props: { selectedColor: '#31CC7C' } })
		const colors = wrapper.findAll('li[role="button"]')
		expect(colors).toHaveLength(8)
		expect(colors.every(color => color.attributes('tabindex') === '0')).toBe(true)
		expect(colors[0].attributes('aria-pressed')).toBe('true')
		await colors[1].trigger('keydown', { key: 'Enter' })
		await colors[2].trigger('keydown', { key: ' ' })
		expect(wrapper.emitted('colorSelected')).toEqual([['#317CCC'], ['#FF7A66']])
	})
})
