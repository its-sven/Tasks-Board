/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { dueChoices } from '../../../../src/tb/dates.js'
import { PRIORITY_GROUPS, priorityChoices, priorityClass, priorityGroup, priorityGroupLabel, priorityName, priorityScale, priorityValueLabel } from '../../../../src/tb/priority.js'
import { statusChoices, statusLabel } from '../../../../src/tb/status.js'

describe('priority', () => {
	it('puts priorities into groups as RFC 5545 does', () => {
		expect([0, 1, 4, 5, 6, 9, '3', undefined].map(priority => priorityGroup({ priority })))
			.toEqual(['none', 'high', 'high', 'medium', 'low', 'low', 'high', 'none'])
		expect(priorityClass({ priority: 2 })).toBe('priority--high')
		expect(priorityClass({ priority: 0 })).toBe('')
	})

	it('has one set of labels and choices', () => {
		expect(PRIORITY_GROUPS.map(priorityName)).toEqual(['Important', 'Normal', 'Someday', 'No priority'])
		expect(PRIORITY_GROUPS.map(priorityGroupLabel)).toEqual(['Important (1–4)', 'Normal (5)', 'Someday (6–9)', 'No priority'])
		expect(priorityChoices().map(({ group, value, label }) => [group, value, label]))
			.toEqual([['high', 1, 'Important (1)'], ['medium', 5, 'Normal (5)'], ['low', 9, 'Someday (9)'], ['none', 0, 'No priority']])
	})
})

describe('status and due choices', () => {
	it('labels the states in column order, waiting asks for a date', () => {
		expect(statusLabel('inProgress')).toBe('In progress')
		expect(statusLabel('unknown')).toBe('unknown')
		expect(statusChoices().map(choice => choice.label)).toEqual(['Open', 'In progress', 'Waiting …', 'Done', 'Cancelled'])
	})

	it('offers the same quick due dates everywhere', () => {
		expect(dueChoices()).toEqual([
			{ days: 0, label: 'Today' },
			{ days: 1, label: 'Tomorrow' },
			{ days: 7, label: 'In one week' },
			{ days: null, label: 'No due date' },
		])
	})
})

describe('priority scale', () => {
	it('offers 1 to 9 in three groups, 1 strongest', () => {
		const scale = priorityScale()
		expect(scale.map(group => group.values.map(item => item.value))).toEqual([[1, 2, 3, 4], [5], [6, 7, 8, 9]])
		expect(scale.flatMap(group => group.values.map(item => item.level))).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1])
		expect(priorityValueLabel(3)).toBe('Priority 3, Important')
		expect(priorityValueLabel(0)).toBe('No priority')
	})
})
