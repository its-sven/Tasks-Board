/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Changes the server did not accept.
 *
 * A failed save stays in the app, so nothing that was typed gets lost, and one
 * message stays on screen until the changes are saved or discarded. Failed
 * creations, deletions and moves are reported once, however many there are.
 */

import { showError, TOAST_PERMANENT_TIMEOUT } from '@nextcloud/dialogs'
import { tbt } from './l10n.js'
import { reloadFromServer } from './replace.js'

// Without it, messages are unstyled and lie under the header
import '@nextcloud/dialogs/style.css'

/** Time in which failures are collected into one message */
const COLLECT = 400

/** task.key => { task, store } */
const unsaved = new Map()
/** action => number of failures */
const failures = new Map()
let toast = null
let noticeTimer = null
let failureTimer = null
let busy = false

/**
 * @param {object} task The task
 * @return {boolean} Whether the task has a change the server did not accept
 */
export function isUnsaved(task) {
	return unsaved.has(task.key)
}

/**
 * Remembers a change that could not be saved
 *
 * @param {object} context The store context
 * @param {object} task The task
 */
export function saveFailed(context, task) {
	if (!unsaved.size) {
		window.addEventListener('beforeunload', warnBeforeLeaving)
	}
	unsaved.set(task.key, { task, context })
	scheduleNotice()
}

/**
 * The task is in line with the server again (saved, reloaded or deleted)
 *
 * @param {object} task The task
 */
export function saved(task) {
	if (unsaved.delete(task.key)) {
		if (!unsaved.size) {
			window.removeEventListener('beforeunload', warnBeforeLeaving)
		}
		scheduleNotice()
	}
}

/**
 * Tells that tasks could not be created, deleted or moved
 *
 * @param {'create'|'delete'|'move'} action What failed
 */
export function actionFailed(action) {
	failures.set(action, (failures.get(action) || 0) + 1)
	clearTimeout(failureTimer)
	failureTimer = setTimeout(() => {
		for (const [name, count] of failures) {
			showError(failureText(name, count))
		}
		failures.clear()
	}, COLLECT)
}

/**
 * @param {string} action What failed
 * @param {number} count How often
 * @return {string}
 */
function failureText(action, count) {
	switch (action) {
	case 'create':
		return count === 1
			? tbt('The task could not be created. Your text is still there, please try again.')
			: tbt('{count} tasks could not be created. Please try again.', { count })
	case 'delete':
		return count === 1
			? tbt('The task could not be deleted.')
			: tbt('{count} tasks could not be deleted.', { count })
	default:
		return count === 1
			? tbt('The task could not be moved.')
			: tbt('{count} tasks could not be moved.', { count })
	}
}

/**
 * @param {Event} event The beforeunload event
 */
function warnBeforeLeaving(event) {
	event.preventDefault()
	event.returnValue = ''
}

/**
 * A live update can replace the task while a field is open. The change is then
 * only in the task the field was opened with, so that one counts for the
 * message and the next try, and the one in the store now for loading it again.
 *
 * @return {object[]} The entries: { task, current, context }
 */
function entries() {
	return [...unsaved.values()].map(({ task, context }) => ({ task, current: task.calendar.tasks[task.uid] || task, context }))
}

/** Sends the changes again */
export async function retry() {
	if (busy) {
		return
	}
	busy = true
	try {
		for (const { task, context } of entries()) {
			await context.dispatch('updateTask', task)
		}
	} finally {
		busy = false
		scheduleNotice()
	}
}

/** Drops the changes and shows the tasks as they are on the server */
export async function discard() {
	if (busy) {
		return
	}
	busy = true
	let unreachable = false
	try {
		for (const { task, current, context } of entries()) {
			try {
				await reloadFromServer(context, current)
				saved(task)
			} catch (error) {
				console.error('Tasks Board: could not reload a task', task.uid, error)
				unreachable = true
			}
		}
	} finally {
		busy = false
		scheduleNotice()
	}
	if (unreachable) {
		showError(tbt('The server could not be reached. Your changes are kept.'))
	}
}

/** Shows or updates the message a moment later */
function scheduleNotice() {
	clearTimeout(noticeTimer)
	noticeTimer = setTimeout(showNotice, COLLECT)
}

/**
 * @param {object[]} list The entries
 * @param {boolean} conflict Whether all of them were changed elsewhere
 * @return {string}
 */
function noticeText(list, conflict) {
	if (list.length === 1) {
		const task = list[0].task.summary
		return conflict
			? tbt('Not saved: "{task}" was changed somewhere else in the meantime. Copy your text if you still need it, then discard your change to load the current version.', { task })
			: tbt('Not saved: your change to "{task}".', { task })
	}
	return conflict
		? tbt('Not saved: {count} tasks were changed somewhere else in the meantime. Discard your changes to load the current versions.', { count: list.length })
		: tbt('Not saved: your changes to {count} tasks.', { count: list.length })
}

/** Shows one message for all unsaved changes */
function showNotice() {
	toast?.hideToast()
	toast = null
	if (!unsaved.size) {
		return
	}
	const list = entries()
	const conflict = list.every(({ task }) => task.conflict)
	const node = document.createElement('div')
	node.className = 'tb-unsaved'
	const text = document.createElement('p')
	text.textContent = noticeText(list, conflict)
	node.append(text)
	const button = (label, action) => {
		const element = document.createElement('button')
		element.type = 'button'
		element.textContent = label
		element.addEventListener('click', (event) => {
			event.stopPropagation()
			action()
		})
		node.append(element)
	}
	if (!conflict) {
		button(tbt('Try again'), retry)
	}
	button(tbt('Discard changes'), discard)
	toast = showError(node, { timeout: TOAST_PERMANENT_TIMEOUT, close: false })
}
