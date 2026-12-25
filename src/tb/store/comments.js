/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Vuex module "tbComments": writing, changing and removing comments of a task
 * (see comments.js). A comment only adds, changes or removes its own COMMENT
 * property, so when someone else saved the task in the meantime (412), the task
 * is loaded again and the change is applied to it once more, instead of
 * discarding it as the usual conflict handling does.
 */

import Task from '../../models/task.js'
import { addComment, commentId, editComment, readComments, removeComment } from '../comments.js'
import { isUnsaved, saved } from '../unsaved.js'
import { requestNotification } from './assignment.js'

import { getCurrentUser } from '@nextcloud/auth'
import { toRaw } from 'vue'

/** Tries to save a change of the comments (a conflict costs one more) */
const ATTEMPTS = 3

/**
 * Loads a task from the server again and puts the new task object in the store
 * (a new object, see live.js: tasks are reactive proxies, ICAL.js compares time zones by identity)
 *
 * @param {object} context The store context
 * @param {object} task The task
 * @return {Promise<object>} The task in the store
 */
async function reloadTask(context, task) {
	const calendar = task.calendar
	const response = await calendar.dav.find(task.uri)
	if (!response) {
		throw new Error('The task is gone')
	}
	const old = toRaw(task)
	const fresh = new Task(response.data, calendar)
	fresh.dav = response
	fresh.subTasks = old.subTasks
	fresh.loadedCompleted = old.loadedCompleted
	context.commit('appendTasksToCalendar', { calendar, tasks: [fresh] })
	context.commit('appendTasks', [fresh])
	context.commit('addTaskToParent', { task: fresh, parent: context.rootGetters.getParentTask(fresh) })
	// The change is made again on the fresh task
	saved(task)
	return context.rootState.tasks.tasks[fresh.key] || fresh
}

/**
 * Applies a change to the comments and saves the task, again on a fresh copy after a conflict
 *
 * @param {object} context The store context
 * @param {object} task The task
 * @param {Function} change vtodo => whether something changed
 * @return {Promise<object>} The task as saved (may be a new object after a conflict)
 */
async function saveChange(context, task, change) {
	let current = task
	// Loading the task again would drop another change that is not saved yet
	const keep = isUnsaved(task)
	for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
		if (!change(current.vtodo)) {
			return current
		}
		current.updateLastModified()
		current._tbComments = readComments(current.vtodo)
		await context.dispatch('updateTask', current)
		const status = current.syncStatus?.status
		if (status !== 'conflict') {
			if (status === 'error') {
				throw new Error('Could not save the task')
			}
			return current
		}
		if (keep) {
			throw new Error('The task has another change that is not saved')
		}
		if (attempt < ATTEMPTS) {
			current = await reloadTask(context, current)
		}
	}
	throw new Error('The task keeps changing on the server')
}

const actions = {
	/**
	 * Adds a comment and notifies the assigned person, whoever assigned the task and
	 * the mentioned persons (the server reads them from the stored comment)
	 *
	 * @param {object} context The store context
	 * @param {object} data Destructuring object
	 * @param {object} data.task The task
	 * @param {string} data.text The text
	 * @param {Array<{uid: string, label: string}>} [data.mentions] Who was chosen with "@"
	 * @return {Promise<object|null>} The comment, null for an empty text
	 */
	async tbAddComment(context, { task, text, mentions = [] }) {
		const user = getCurrentUser()
		const id = commentId()
		let added = null
		const saved = await saveChange(context, task, vtodo => {
			added = addComment(vtodo, { text, author: user?.uid || '', authorName: user?.displayName || user?.uid || '', id, mentions })
			return added !== null
		})
		if (added) {
			requestNotification('comment', saved, { commentId: id })
		}
		return added
	},

	/**
	 * Changes the text of a comment and notifies the persons who are newly mentioned
	 *
	 * @param {object} context The store context
	 * @param {object} data Destructuring object
	 * @param {object} data.task The task
	 * @param {string} data.id The id of the comment
	 * @param {string} data.text The new text
	 * @param {Array<{uid: string, label: string}>} [data.mentions] Who was chosen with "@" (default: as stored)
	 * @return {Promise}
	 */
	async tbEditComment(context, { task, id, text, mentions = null }) {
		const mentioned = vtodo => readComments(vtodo).find(comment => comment.id === id)?.mentions?.map(mention => mention.uid) || []
		let added = []
		const saved = await saveChange(context, task, vtodo => {
			const before = mentioned(vtodo)
			const changed = editComment(vtodo, id, text, new Date(), mentions)
			added = changed ? mentioned(vtodo).filter(uid => !before.includes(uid) && uid !== getCurrentUser()?.uid) : []
			return changed
		})
		if (added.length) {
			requestNotification('mention', saved, { commentId: id, persons: added })
		}
	},

	/**
	 * Removes a comment
	 *
	 * @param {object} context The store context
	 * @param {object} data Destructuring object
	 * @param {object} data.task The task
	 * @param {string} data.id The id of the comment
	 * @return {Promise}
	 */
	async tbRemoveComment(context, { task, id }) {
		await saveChange(context, task, vtodo => removeComment(vtodo, id))
	},
}

export default { actions }
