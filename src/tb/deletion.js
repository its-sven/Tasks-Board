/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * A deletion waits a few seconds before it is sent. Only the list shows that
 * on the task, so a message with "Undo" stays on screen in every view.
 */

import { showUndo, TOAST_PERMANENT_TIMEOUT } from '@nextcloud/dialogs'
import { tbt } from './l10n.js'

// Without it, messages are unstyled and lie under the header
import '@nextcloud/dialogs/style.css'

let toast = null
let shown = ''
let timer = null

/**
 * Shows, updates or hides the message. Call it whenever the tasks waiting for
 * deletion change.
 *
 * @param {object} context The store context
 */
export function showPendingDeletions(context) {
	clearTimeout(timer)
	timer = setTimeout(() => {
		const tasks = Object.values(context.state.deletedTasks)
		const keys = tasks.map(task => task.key).sort().join()
		if (keys === shown) {
			return
		}
		shown = keys
		toast?.hideToast()
		toast = null
		if (!tasks.length) {
			return
		}
		const text = tasks.length === 1
			? tbt('"{task}" is being deleted', { task: tasks[0].summary })
			: tbt('{count} tasks are being deleted', { count: tasks.length })
		toast = showUndo(text, () => {
			for (const task of Object.values(context.state.deletedTasks)) {
				context.dispatch('clearTaskDeletion', task)
			}
		}, { timeout: TOAST_PERMANENT_TIMEOUT })
	}, 50)
}
