/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Opening a task in the sidebar from the table, board, timeline and dependencies.
 */

import { loadCompletedSubtasks } from './closed.js'

/**
 * The route that opens a task in the list or collection shown
 *
 * @param {object} route The current route
 * @param {object} task The task
 * @param {string|null} collectionId The collection shown (default: the one of the route)
 * @return {object|null} The location, null if neither a list nor a collection is shown
 */
export function taskRoute(route, task, collectionId = null) {
	const calendarId = route.params?.calendarId
	if (calendarId) {
		return { name: 'calendarsTask', params: { calendarId, taskId: task.uri } }
	}
	const collection = collectionId || route.params?.collectionId
	return collection ? { name: 'collectionsTask', params: { collectionId: collection, taskId: task.uri } } : null
}

/**
 * Opens a task in the sidebar and loads its completed subtasks
 *
 * @param {object} vm The component (for $route, $router, $store)
 * @param {object} task The task
 * @param {string|null} collectionId The collection shown (default: the one of the route)
 * @return {Promise}
 */
export async function openTask(vm, task, collectionId = null) {
	if (vm.$route.params.taskId === task.uri) {
		return
	}
	loadCompletedSubtasks(vm.$store, task).catch(console.error)
	const location = taskRoute(vm.$route, task, collectionId)
	if (location) {
		await vm.$router.push(location)
	}
}
