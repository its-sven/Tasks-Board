/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Requests that are running, per list, so a list is never loaded twice at the same time
const running = new Map()

/**
 * Loads the completed tasks of the lists that do not have them yet
 *
 * @param {object} store The store
 * @param {Array} calendars The lists
 * @return {Promise}
 */
export function loadCompletedTasks(store, calendars) {
	return Promise.all(calendars
		.filter(calendar => calendar && !calendar.loadedCompleted)
		.map(calendar => {
			if (!running.has(calendar.id)) {
				const request = store.dispatch('getTasksFromCalendar', { calendar, completed: true, related: null })
					.finally(() => running.delete(calendar.id))
				running.set(calendar.id, request)
			}
			return running.get(calendar.id)
		}))
}

// Requests for the completed subtasks of one task that are running, per task
const runningSubtasks = new Map()

/**
 * Loads the completed subtasks of a task, unless they are there already
 * (loaded for the task, or with all completed tasks of its list)
 *
 * @param {object} store The store
 * @param {object} task The task
 * @return {Promise}
 */
export function loadCompletedSubtasks(store, task) {
	if (!task || task.loadedCompleted || task.calendar?.loadedCompleted) {
		return Promise.resolve()
	}
	if (!runningSubtasks.has(task.key)) {
		const request = store.dispatch('getTasksFromCalendar', { calendar: task.calendar, completed: true, related: task.uid })
			.finally(() => runningSubtasks.delete(task.key))
		runningSubtasks.set(task.key, request)
	}
	return runningSubtasks.get(task.key)
}
