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

/**
 * Opens a task in the sidebar and scrolls to its comments
 *
 * @param {object} vm The component (for $route, $router, $store)
 * @param {object} task The task
 * @return {Promise}
 */
export async function openComments(vm, task) {
	await openTask(vm, task)
	const comments = await sidebarSection('tb-sidebar-comments')
	comments?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

/**
 * Waits up to two seconds for a section of the sidebar. The sidebar may still
 * be loading, and its fields move above the section a moment later: scrolling
 * before that would stop short of the section.
 *
 * @param {string} id The id of the section
 * @return {Promise<HTMLElement|null>}
 */
export async function sidebarSection(id) {
	for (let i = 0; i < 20; i++) {
		const fields = document.querySelector('.tb-sidebar-fields')
		if (document.getElementById(id) && (!fields || fields.childElementCount)) {
			break
		}
		await new Promise(resolve => setTimeout(resolve, 100))
	}
	return document.getElementById(id)
}
