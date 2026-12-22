/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { clampPercent } from '../../../../src/tb/percent.js'

describe('clampPercent', () => {
	it('keeps whole percent between 0 and 100', () => {
		expect(['33', 40.6, -5, 120, null, 'x'].map(clampPercent)).toEqual([33, 41, 0, 100, 0, 0])
	})
})
