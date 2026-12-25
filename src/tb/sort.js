/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Sorting and grouping additions of Tasks Board (pure functions).
 */

import { sort as upstreamSort } from '../store/storeHelper.js'
import { assigneesOf, peopleLabel } from './assignee.js'
import { parentTask } from './board.js'
import { boardColumn, followUpDate, followUpState, isWaitingTagName } from './waiting.js'
import { PRIORITY_GROUPS, priorityGroup } from './priority.js'

import moment from '@nextcloud/moment'

/** Order of the status groups (same as the board columns, active work first) */
const STATUS_ORDER = ['inProgress', 'open', 'waiting', 'done', 'cancelled']

/** Possible groupings of the list view */
export const GROUPINGS = ['none', 'status', 'tag', 'priority', 'assignee']

/**
 * @param {object} a Task
 * @param {object} b Task
 * @return {number}
 */
function byPriority(a, b) {
	// Priority 0 (none) last, 1 highest
	const pa = +a.priority || 10
	const pb = +b.priority || 10
	return pa - pb
}

/**
 * @param {object} a Task
 * @param {object} b Task
 * @return {number}
 */
function bySummary(a, b) {
	return a.summary.localeCompare(b.summary, undefined, { numeric: true })
}

/**
 * By assigned persons (names), unassigned tasks last
 *
 * @param {object} a Task
 * @param {object} b Task
 * @return {number}
 */
function byAssignee(a, b) {
	const na = peopleLabel(assigneesOf(a))
	const nb = peopleLabel(assigneesOf(b))
	if (!na || !nb) {
		return (na ? 0 : 1) - (nb ? 0 : 1)
	}
	return na.localeCompare(nb)
}

/**
 * Sorts tasks. Handles the extra sort orders and delegates all others to upstream.
 *
 * @param {Array} tasks The tasks
 * @param {string} sortOrder The sort order
 * @param {boolean|number} sortDirection Reverse the order
 * @param {moment} now The current time
 * @return {Array} The sorted tasks (new array for the extra orders)
 */
export function sort(tasks, sortOrder = 'default', sortDirection = false, now = moment()) {
	let comparator
	switch (sortOrder) {
	case 'status':
		comparator = (a, b) => (STATUS_ORDER.indexOf(boardColumn(a, now)) - STATUS_ORDER.indexOf(boardColumn(b, now)))
			|| byPriority(a, b) || bySummary(a, b)
		break
	case 'progress':
		// Most advanced first
		comparator = (a, b) => ((b.completed ? 100 : b.complete) - (a.completed ? 100 : a.complete))
			|| byPriority(a, b) || bySummary(a, b)
		break
	case 'assignee':
		comparator = (a, b) => byAssignee(a, b) || byPriority(a, b) || bySummary(a, b)
		break
	case 'calendar':
		// By list name (table view)
		comparator = (a, b) => (a.calendar?.displayName || '').localeCompare(b.calendar?.displayName || '')
			|| byPriority(a, b) || bySummary(a, b)
		break
	case 'followUp': {
		// Earliest follow-up first, tasks that do not wait last (table view)
		const time = task => (followUpState(task, now) ? followUpDate(task, now)?.valueOf() : null) ?? Infinity
		comparator = (a, b) => (time(a) - time(b) || 0) || byPriority(a, b) || bySummary(a, b)
		break
	}
	case 'parent':
		// Subtasks below their main task (table view)
		comparator = (a, b) => {
			const pa = parentTask(a)
			const pb = parentTask(b)
			return (pa || a).summary.localeCompare((pb || b).summary, undefined, { numeric: true })
				|| (pa ? 1 : 0) - (pb ? 1 : 0)
				|| bySummary(a, b)
		}
		break
	default:
		return upstreamSort(tasks, sortOrder, sortDirection)
	}
	const sorted = [...tasks].sort(comparator)
	return sortDirection ? sorted.reverse() : sorted
}

/**
 * Groups tasks for the list view.
 *
 * @param {Array} tasks The (root) tasks
 * @param {string} grouping One of GROUPINGS
 * @param {moment} now The current time
 * @return {Array} Groups: { key, type, value, tasks[] } in display order (empty groups omitted)
 */
export function groupTasks(tasks, grouping, now = moment()) {
	if (grouping === 'status') {
		return STATUS_ORDER
			.map(column => ({ key: 'status-' + column, type: 'status', value: column, tasks: tasks.filter(task => boardColumn(task, now) === column) }))
			.filter(group => group.tasks.length)
	}
	if (grouping === 'priority') {
		return PRIORITY_GROUPS
			.map(group => ({ key: 'priority-' + group, type: 'priority', value: group, tasks: tasks.filter(task => priorityGroup(task) === group) }))
			.filter(group => group.tasks.length)
	}
	if (grouping === 'assignee') {
		// A task with several persons shows up under each of them
		const byPerson = new Map()
		const unassigned = []
		for (const task of tasks) {
			const people = assigneesOf(task)
			if (!people.length) {
				unassigned.push(task)
			}
			for (const { uid, displayName } of people) {
				if (!byPerson.has(uid)) {
					byPerson.set(uid, { key: 'assignee-' + uid, type: 'assignee', value: displayName, uid, tasks: [] })
				}
				byPerson.get(uid).tasks.push(task)
			}
		}
		const groups = [...byPerson.values()].sort((a, b) => a.value.localeCompare(b.value))
		if (unassigned.length) {
			groups.push({ key: 'assignee-none', type: 'assigneeNone', value: null, tasks: unassigned })
		}
		return groups
	}
	if (grouping === 'tag') {
		// A task with several tags shows up in each of its tags. The waiting tag is no category.
		const byTag = new Map()
		const untagged = []
		for (const task of tasks) {
			const tags = task.tags.filter(tag => !isWaitingTagName(tag))
			if (!tags.length) {
				untagged.push(task)
			}
			for (const tag of tags) {
				if (!byTag.has(tag)) {
					byTag.set(tag, [])
				}
				byTag.get(tag).push(task)
			}
		}
		const groups = [...byTag.keys()]
			.sort((a, b) => a.localeCompare(b))
			.map(tag => ({ key: 'tag-' + tag, type: 'tag', value: tag, tasks: byTag.get(tag) }))
		if (untagged.length) {
			groups.push({ key: 'tag-none', type: 'tagNone', value: null, tasks: untagged })
		}
		return groups
	}
	return [{ key: 'all', type: 'all', value: null, tasks }]
}

/**
 * Key under which list settings (sorting, grouping) of a route are stored.
 * Unlike the board, every collection can have its own sorting.
 *
 * @param {object} route The route
 * @return {string|null} The key
 */
export function sortKeyForRoute(route) {
	if (route.params.calendarId) {
		return 'calendar:' + route.params.calendarId
	}
	if (route.params.collectionId) {
		return 'collection:' + route.params.collectionId
	}
	return null
}
