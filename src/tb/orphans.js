/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Deleting a task deletes its subtasks. The ones that are not loaded, usually
 * the completed ones, have to be fetched first, or they stay without a parent.
 */

import Task from '../models/task.js'

import { findVTODObyState } from '../store/cdav-requests.js'

/**
 * Loads the subtasks of a task that the app does not have yet. Throws when the
 * server cannot be asked.
 *
 * @param {object} context The store context
 * @param {object} task The task
 */
export async function loadAllSubtasks(context, task) {
	const { calendar } = task
	// Two requests: the query builder cannot ask for both states of one parent at once
	const responses = await Promise.all([true, false].map(completed => findVTODObyState(calendar, completed, task.uid)))
	const response = responses.flatMap(items => items || [])
	for (const item of response) {
		const child = new Task(item.data, calendar)
		// The server matches parts of the UID too
		if (child.related !== task.uid || calendar.tasks[child.uid]) {
			continue
		}
		child.dav = item
		context.commit('appendTasksToCalendar', { calendar, tasks: [child] })
		context.commit('appendTasks', [child])
		context.commit('addTaskToParent', { task: child, parent: task })
	}
}
