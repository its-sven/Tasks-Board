/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Parent and subtask lookups in one pass (pure), instead of searching the whole
 * list for every task.
 */

/**
 * @param {object|Array} tasks The tasks to search in: the tasks of a list
 *   (keyed by UID) or an array of tasks of several lists
 * @return {Function} task => whether its parent is among the tasks
 */
export function parentFinder(tasks) {
	if (Array.isArray(tasks)) {
		const uids = new Set(tasks.map(task => task.uid))
		return task => uids.has(task.related)
	}
	// Read by key: UIDs like "constructor" must not find what every object has
	return task => tasks[task.related]?.uid === task.related
}

/**
 * @param {Array} tasks Tasks
 * @return {Map<string, Array>} The subtasks per parent UID, in the given order
 */
export function groupByParent(tasks) {
	const groups = new Map()
	for (const task of tasks) {
		if (!task.related) {
			continue
		}
		if (!groups.has(task.related)) {
			groups.set(task.related, [])
		}
		groups.get(task.related).push(task)
	}
	return groups
}
