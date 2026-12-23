/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Task from '../models/task.js'

import { toRaw } from 'vue'

/**
 * Replaces a task by the version of the server. The task object is replaced
 * instead of changed in place: the store keeps tasks as reactive proxies, and
 * ICAL.js compares time zones by identity.
 *
 * @param {object} store The store (or an action context)
 * @param {object} existing The task as it is now
 * @param {object} fresh A new Task made from the server data
 * @param {object} item The calendar object (VObject) from the server
 */
export function replaceTask(store, existing, fresh, item) {
	const { calendar } = fresh
	const old = toRaw(existing)
	fresh.dav = item
	fresh.subTasks = old.subTasks
	fresh.loadedCompleted = old.loadedCompleted
	if (old.related && old.related !== fresh.related) {
		// Moved to another main task
		const oldParent = calendar.tasks[old.related]
		if (oldParent) {
			delete oldParent.subTasks[old.uid]
		}
	}
	store.commit('appendTasksToCalendar', { calendar, tasks: [fresh] })
	store.commit('appendTasks', [fresh])
	store.commit('addTaskToParent', { task: fresh, parent: (fresh.related && calendar.tasks[fresh.related]) || null })
}

/**
 * Reads a task from the server again and drops local changes. A task that no
 * longer exists there goes away here too.
 *
 * @param {object} store The store (or an action context)
 * @param {object} task The task
 */
export async function reloadFromServer(store, task) {
	try {
		await task.dav.fetchCompleteData(true)
	} catch (error) {
		if (error?.status !== 404) {
			throw error
		}
		store.commit('deleteTask', task)
		store.commit('deleteTaskFromParent', { task, parent: (task.related && task.calendar.tasks[task.related]) || null })
		store.commit('deleteTaskFromCalendar', task)
		return
	}
	replaceTask(store, task, new Task(task.dav.data, task.calendar), toRaw(task).dav)
}
