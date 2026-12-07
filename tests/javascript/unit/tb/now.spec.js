/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { NOW_INTERVAL, nowMixin } from '../../../../src/tb/now.js'

import { mount } from '@vue/test-utils'
// eslint-disable-next-line n/no-unpublished-import
import MockDate from 'mockdate'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const Clock = {
	mixins: [nowMixin],
	template: '<span>{{ now.format("HH:mm") }} {{ today }}</span>',
}

describe('shared current time', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
		MockDate.set(new Date(2026, 11, 7, 9, 59, 30))
	})
	afterEach(() => {
		vi.useRealTimers()
		// Back to the fixed date of the other tests
		MockDate.set(new Date('2019-01-01T12:34:56'))
	})

	it('moves on while a component uses it and stops with the last one', async () => {
		const first = mount(Clock)
		const second = mount(Clock)
		await nextTick()
		expect(first.text()).toBe('09:59 2026-12-07')
		expect(vi.getTimerCount()).toBe(1)

		MockDate.set(new Date(2026, 11, 7, 10, 0, 30))
		vi.advanceTimersByTime(NOW_INTERVAL)
		await nextTick()
		expect(first.text()).toBe('10:00 2026-12-07')
		expect(second.text()).toBe('10:00 2026-12-07')

		first.unmount()
		expect(vi.getTimerCount()).toBe(1)
		second.unmount()
		expect(vi.getTimerCount()).toBe(0)
	})
})
