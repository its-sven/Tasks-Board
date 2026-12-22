/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Priorities in groups as in RFC 5545 (1–4 high, 5 medium, 6–9 low) plus
 * "none": the group of a task, the value written when a group is chosen,
 * labels and colours. One place for the board, list, table, selection bar
 * and dashboard.
 */

import { tbt } from './l10n.js'

/** Groups in display order */
export const PRIORITY_GROUPS = ['high', 'medium', 'low', 'none']

/** Value written when a group is chosen */
export const PRIORITY_VALUES = { high: 1, medium: 5, low: 9, none: 0 }

/** Colour of a group */
const PRIORITY_COLORS = { high: 'var(--tb-prio-high)', medium: 'var(--tb-prio-medium)', low: 'var(--tb-prio-low)', none: 'var(--color-text-maxcontrast)' }

/**
 * Priority group (1–4 important, 5 normal, 6–9 someday)
 *
 * @param {object} task The task
 * @return {string} 'high', 'medium', 'low' or 'none'
 */
export function priorityGroup(task) {
	const priority = +task.priority
	if (priority > 0 && priority < 5) {
		return 'high'
	}
	if (priority === 5) {
		return 'medium'
	}
	if (priority > 5) {
		return 'low'
	}
	return 'none'
}

/**
 * CSS class for the priority colour of a task (none: empty)
 *
 * @param {object} task The task
 * @return {string}
 */
export function priorityClass(task) {
	const group = priorityGroup(task)
	return group === 'none' ? '' : 'priority--' + group
}

/**
 * Short name of a group, e.g. "Important"
 *
 * @param {string} group The group
 * @return {string}
 */
export function priorityName(group) {
	return {
		high: tbt('Important'),
		medium: tbt('Normal'),
		low: tbt('Someday'),
		none: tbt('No priority'),
	}[group] || group
}

/**
 * Name of a group with its range, e.g. "Important (1–4)" (rows, groups, charts)
 *
 * @param {string} group The group
 * @return {string}
 */
export function priorityGroupLabel(group) {
	return {
		high: tbt('Important (1–4)'),
		medium: tbt('Normal (5)'),
		low: tbt('Someday (6–9)'),
		none: tbt('No priority'),
	}[group] || group
}

/**
 * The choices to set a priority, with the value written, e.g. "Important (1)"
 *
 * @return {Array<{group: string, value: number, label: string, color: string}>}
 */
export function priorityChoices() {
	const labels = {
		high: tbt('Important (1)'),
		medium: tbt('Normal (5)'),
		low: tbt('Someday (9)'),
		none: tbt('No priority'),
	}
	return PRIORITY_GROUPS.map(group => ({ group, value: PRIORITY_VALUES[group], label: labels[group], color: PRIORITY_COLORS[group] }))
}

/**
 * All single values for the sidebar, grouped, 1 = most important.
 * "level" grows with importance (9 for value 1, 1 for value 9).
 *
 * @return {Array<{group: string, name: string, values: Array<{value: number, level: number, label: string}>}>}
 */
export function priorityScale() {
	return [['high', [1, 2, 3, 4]], ['medium', [5]], ['low', [6, 7, 8, 9]]].map(([group, values]) => ({
		group,
		name: priorityName(group),
		values: values.map(value => ({ value, level: 10 - value, label: priorityValueLabel(value) })),
	}))
}

/**
 * Full name of a single value, e.g. "Priority 3, Important"
 *
 * @param {number} value 0 to 9
 * @return {string}
 */
export function priorityValueLabel(value) {
	const group = priorityGroup({ priority: value })
	return group === 'none' ? priorityName(group) : tbt('Priority {priority}', { priority: +value }) + ', ' + priorityName(group)
}
