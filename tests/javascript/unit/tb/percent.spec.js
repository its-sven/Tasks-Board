/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { clampPercent, snapPercent, stepPercent } from '../../../../src/tb/percent.js'

describe('clampPercent', () => {
	it('keeps whole percent between 0 and 100', () => {
		expect(['33', 40.6, -5, 120, null, 'x'].map(clampPercent)).toEqual([33, 41, 0, 100, 0, 0])
	})
})

describe('steps of the progress bar', () => {
	it('snaps to fives, 0 and 100 are reached from nearby', () => {
		expect([77, 29, 2, 3, 98, 75].map(snapPercent)).toEqual([75, 30, 0, 5, 100, 75])
	})

	it('moves to the next step with the keyboard, also from a value in between', () => {
		expect(stepPercent(77, 'ArrowRight')).toBe(80)
		expect(stepPercent(77, 'ArrowLeft')).toBe(75)
		expect(stepPercent(75, 'ArrowRight')).toBe(80)
		expect(stepPercent(75, 'ArrowDown')).toBe(70)
		expect(stepPercent(90, 'PageUp')).toBe(100)
		expect(stepPercent(3, 'ArrowLeft')).toBe(0)
		expect(stepPercent(40, 'End')).toBe(100)
		expect(stepPercent(40, 'Home')).toBe(0)
		expect(stepPercent(40, 'Tab')).toBeNull()
	})
})
