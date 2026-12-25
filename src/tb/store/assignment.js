/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Vuex module "tbAssignment": who can be assigned per list, assigning tasks,
 * and the notifications after assigning or completing a task.
 */

import Requests from '../../services/requests.js'
import { assigneesOf, completedRecipients, writeAssignees } from '../assignee.js'

import { getCurrentUser } from '@nextcloud/auth'
import { generateUrl } from '@nextcloud/router'

/* global appName */

/**
 * @return {string} User id of the current user ('' if unknown)
 */
export function currentUid() {
	return getCurrentUser()?.uid || ''
}

/**
 * The current user as a person to assign
 *
 * @param {object} getters The store getters (for the e-mail address)
 * @return {{uid: string, displayName: string, email: string, assignedBy: string}}
 */
export function currentPerson(getters) {
	const user = getCurrentUser()
	let email = ''
	try {
		email = getters?.getCurrentUserPrincipalEmail || ''
	} catch {
		email = ''
	}
	return { uid: user?.uid || '', displayName: user?.displayName || user?.uid || '', email, assignedBy: user?.uid || '' }
}

/**
 * Waits until a running save of the task has finished (max. 10 s)
 *
 * @param {object} task The task
 * @return {Promise}
 */
async function waitForSave(task) {
	for (let i = 0; i < 100 && (task.updateRunning || task.updateScheduled); i++) {
		await new Promise(resolve => setTimeout(resolve, 100))
	}
}

/**
 * Asks the server to send a notification. The server checks the stored task.
 *
 * @param {string} type assigned, completed, comment or mention
 * @param {object} task The task
 * @param {object} extra More fields: { commentId } for a comment, { persons } who are newly assigned or mentioned
 * @return {Promise<object|null>} The answer ({ sent, reason })
 */
export async function requestNotification(type, task, extra = {}) {
	try {
		await waitForSave(task)
		const response = await Requests.post(generateUrl('apps/' + appName + '/api/v1/board/notify'), {
			...extra,
			type,
			calendarId: task.calendar.id,
			taskUri: task.uri,
		})
		return response?.data?.data || null
	} catch (error) {
		console.error('Could not send the notification', error)
		return null
	}
}

const state = {
	/** Persons per list id: { loading, people } */
	assignees: {},
}

const getters = {
	/**
	 * Persons a task of the list can be assigned to
	 *
	 * @param {object} state The module state
	 * @return {Function} (calendarId) => Array
	 */
	tbAssigneesFor: (state) => (calendarId) => state.assignees[calendarId]?.people || [],
}

const mutations = {
	setTbAssignees(state, { calendarId, people, loading = false, failed = false }) {
		state.assignees = { ...state.assignees, [calendarId]: { people, loading, failed } }
	},

	/**
	 * Sets the assigned persons of a task (without saving)
	 *
	 * @param {object} state The module state
	 * @param {object} data Destructuring object
	 * @param {object} data.task The task
	 * @param {Array} data.people The persons
	 * @param {string} data.assignedBy User id of the person who assigns
	 */
	tbSetAssignees(state, { task, people, assignedBy }) {
		task._tbAssignees = writeAssignees(task.vtodo, people, assignedBy)
		task.updateLastModified?.()
	},
}

const actions = {
	/**
	 * Loads who can be assigned in a list (once per list)
	 *
	 * @param {object} context The store context
	 * @param {object} data Destructuring object
	 * @param {object} data.calendar The list
	 * @param {boolean} data.force Load again
	 * @return {Promise<Array>}
	 */
	async loadTbAssignees(context, { calendar, force = false }) {
		const cached = context.state.assignees[calendar.id]
		// After an error the list is loaded again the next time
		if (cached && !force && !cached.failed) {
			return cached.people
		}
		context.commit('setTbAssignees', { calendarId: calendar.id, people: cached?.people || [], loading: true })
		try {
			const response = await Requests.get(generateUrl('apps/' + appName + '/api/v1/board/assignees/{calendarId}', { calendarId: calendar.id }))
			const people = Array.isArray(response?.data?.data) ? response.data.data : []
			context.commit('setTbAssignees', { calendarId: calendar.id, people })
			return people
		} catch (error) {
			console.error('Could not load the persons of list ' + calendar.id, error)
			context.commit('setTbAssignees', { calendarId: calendar.id, people: cached?.people || [], failed: true })
			return cached?.people || []
		}
	},

	/**
	 * Sets the assigned persons of a task (none: removes the assignment), saves it
	 * and notifies the persons who are new.
	 *
	 * @param {object} context The store context
	 * @param {object} data Destructuring object
	 * @param {object} data.task The task
	 * @param {Array} data.people [{ uid, displayName, email }]
	 * @param {boolean} data.notify Send a notification
	 * @return {Promise}
	 */
	async setTbAssignees(context, { task, people, notify = true }) {
		const before = assigneesOf(task).map(person => person.uid)
		const after = people.map(person => person.uid)
		const added = after.filter(uid => !before.includes(uid))
		const removed = before.filter(uid => !after.includes(uid))
		if (!added.length && !removed.length) {
			return
		}
		const me = currentUid()
		context.commit('tbSetAssignees', { task, people, assignedBy: me })
		await context.dispatch('updateTask', task)
		// Nobody is told about a change that was not saved
		if (!notify || task.syncStatus?.status === 'error') {
			return
		}
		// Also when a person was removed: the server removes outdated notifications
		if ([...added, ...removed].some(uid => uid !== me)) {
			await requestNotification('assigned', task, { persons: added })
		}
	},
}

/** Mutations that complete a task */
const COMPLETING_MUTATIONS = ['setComplete', 'setStatus', 'setCompletedDate']

/**
 * Vuex plugin: when someone completes a task that another person assigned or
 * shares, that person gets a notification (after the task was saved).
 *
 * @param {object} store The Vuex store
 */
export function tbAssignmentPlugin(store) {
	store.subscribe((mutation) => {
		const task = mutation.payload?.task
		if (!task || !COMPLETING_MUTATIONS.includes(mutation.type)) {
			return
		}
		task._tbCompletionPending = !!task.completed
	})
	store.subscribeAction({
		after: (action) => {
			if (action.type !== 'updateTask') {
				return
			}
			const task = action.payload
			// A change that was not saved is announced when it is sent again
			if (!task || !task._tbCompletionPending || task.syncStatus?.status === 'error') {
				return
			}
			task._tbCompletionPending = false
			// Also without anyone to tell: the server removes the "assigned" notifications of the others
			const me = currentUid()
			if (!task.completed || !assigneesOf(task).some(person => person.uid !== me || (person.assignedBy && person.assignedBy !== me))) {
				return
			}
			const recipients = completedRecipients(task).filter(uid => uid !== me)
			// Subtasks completed together with their main task: one notification for the main task is enough
			const parent = task.related ? store.getters.getParentTask(task) : null
			// Without anyone to tell, the server still has to remove the notifications of this subtask
			if (parent?.completed && recipients.length && recipients.every(uid => completedRecipients(parent).includes(uid))) {
				return
			}
			requestNotification('completed', task)
		},
	})
}

export default { state, getters, mutations, actions }
