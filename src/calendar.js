/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Loaded on the pages of the Calendar app (see BeforeTemplateRenderedListener):
 * a click on a task opens it in Tasks Board instead of the Tasks app.
 *
 * Newer Calendar apps show the task as a link that opens the Tasks app in a new
 * tab: the link gets the address of Tasks Board before the browser follows it.
 *
 * Without such a link the Calendar app announces the click on the event bus and
 * then opens the Tasks app itself (or shows a hint if it is disabled). The address
 * of Tasks Board is set right after that, so it wins in both cases.
 */

import { taskUrlFromCalendar, taskUrlFromLink } from './tb/calendar.js'

import { subscribe } from '@nextcloud/event-bus'
import { generateUrl } from '@nextcloud/router'

// The browser follows the link of the current click, so the event bus has nothing to do
let followsLink = false

/**
 * @param {MouseEvent} event The click, before the Calendar app sees it
 */
function useTasksBoard(event) {
	const link = event.target.closest?.('a[href]')
	const path = taskUrlFromLink(link?.getAttribute('href'))
	if (!path) {
		return
	}
	link.setAttribute('href', generateUrl(path))
	// A plain click stays in this tab, with Ctrl, Shift or the middle button the browser decides
	link.removeAttribute('target')
	followsLink = event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0
	setTimeout(() => {
		followsLink = false
	})
}

document.addEventListener('click', useTasksBoard, true)
document.addEventListener('auxclick', useTasksBoard, true)

subscribe('calendar:handle-todo-click', (event) => {
	if (followsLink) {
		return
	}
	const path = taskUrlFromCalendar(event)
	if (!path) {
		return
	}
	const url = generateUrl(path)
	// After the Calendar app has set its own address in the same click
	queueMicrotask(() => {
		window.location.href = url
	})
})
