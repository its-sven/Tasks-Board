/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Preview when pointing at a symbol of a list row, board card or table row
 * (TbHoverCard). Symbols carry data-tb-preview="<kind>"; the task comes from
 * the closest element with data-task-key. This file holds what the card shows
 * and where it goes, the component only draws it.
 */

import { findTaskItems } from './markdown.js'
import { linkConflict, linkTypeLabel } from './dependencies.js'

import moment from '@nextcloud/moment'

/** The kinds of preview */
export const PREVIEW_KINDS = Object.freeze(['notes', 'checklist', 'subtasks', 'comments', 'deps', 'followUp', 'dates', 'assignee', 'progress', 'alarms'])

/** Rest on a symbol before the preview opens (ms) */
export const SHOW_DELAY = 400

/** Time to move into the preview before it closes (ms) */
export const HIDE_DELAY = 200

/**
 * Whether the device can point at things (not on touch screens)
 *
 * @return {boolean}
 */
export function canHover() {
	return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: hover)').matches
}

/**
 * Whether the preview is on (setting per person, on by default)
 *
 * @param {object} prefs The preferences (tbPrefs)
 * @return {boolean}
 */
export function hoverPreviewOn(prefs) {
	return prefs?.hoverPreview !== false
}

/**
 * For components with symbols that have a preview: tbHoverOn is true when the
 * preview shows the content, the symbols then leave out their simple tooltip
 */
export const hoverTitleMixin = {
	computed: {
		tbHoverOn() {
			return hoverPreviewOn(this.$store.getters.tbPrefs) && canHover()
		},
	},
}

/**
 * Finds a task by its key (uid~calendar id)
 *
 * @param {Array} calendars The task lists (getTaskCalendars)
 * @param {string} key The key
 * @return {object|null}
 */
export function taskByKey(calendars, key) {
	for (const calendar of calendars || []) {
		const suffix = '~' + calendar.id
		if (key && key.endsWith(suffix)) {
			const task = calendar.tasks?.[key.slice(0, -suffix.length)]
			if (task) {
				return task
			}
		}
	}
	return null
}

/**
 * Where the preview goes: below the symbol, above it when there is no room
 * below; always inside the window
 *
 * @param {{left: number, top: number, bottom: number, width: number}} anchor The symbol (getBoundingClientRect)
 * @param {{width: number, height: number}} card Size of the preview
 * @param {{width: number, height: number}} view Size of the window
 * @param {number} gap Space between symbol and preview
 * @return {{left: number, top: number, placement: string}}
 */
export function previewPosition(anchor, card, view, gap = 6) {
	const margin = 8
	const below = view.height - anchor.bottom - gap - margin
	const above = anchor.top - gap - margin
	const placement = card.height <= below || below >= above ? 'bottom' : 'top'
	let top = placement === 'bottom' ? anchor.bottom + gap : anchor.top - gap - card.height
	top = Math.max(margin, Math.min(top, view.height - card.height - margin))
	let left = anchor.left + anchor.width / 2 - card.width / 2
	left = Math.max(margin, Math.min(left, view.width - card.width - margin))
	return { left: Math.round(left), top: Math.round(top), placement }
}

/**
 * The checklist items of a note with their text
 *
 * @param {string} note The note (markdown)
 * @return {Array} [{ text, checked }]
 */
export function checklistItems(note) {
	const lines = (note || '').split('\n')
	return findTaskItems(note).map(item => ({
		text: lines[item.line].replace(/^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s*/, '').trim(),
		checked: item.checked,
	}))
}

/**
 * The subtasks for the preview: open ones first, then by due date and name
 *
 * @param {object} task The task
 * @return {Array} The subtasks
 */
export function previewSubtasks(task) {
	const due = sub => (sub.dueMoment?.isValid() ? sub.dueMoment.valueOf() : Infinity)
	return Object.values(task?.subTasks || {})
		.filter(sub => !sub.deleted)
		.sort((a, b) => Number(a.closed) - Number(b.closed) || due(a) - due(b) || String(a.summary).localeCompare(String(b.summary)))
}

/**
 * Whole days from today to a date (negative: in the past)
 *
 * @param {moment} date The date
 * @param {moment} now Now
 * @return {number|null}
 */
export function daysFromToday(date, now = moment()) {
	if (!date || !date.isValid()) {
		return null
	}
	return date.clone().startOf('day').diff(now.clone().startOf('day'), 'days')
}

/**
 * Days from start to due (both counted), null without both dates
 *
 * @param {object} task The task
 * @return {number|null}
 */
export function durationDays(task) {
	const start = task?.startMoment
	const due = task?.dueMoment
	if (!start?.isValid() || !due?.isValid() || due.isBefore(start)) {
		return null
	}
	return due.clone().startOf('day').diff(start.clone().startOf('day'), 'days') + 1
}

/**
 * The dependencies of a task for the preview
 *
 * @param {object} task The task
 * @param {object} getters Store getters (tbPredecessors, tbSuccessors, tbNeeds, tbNeededBy)
 * @return {{before: Array, after: Array}} Each [{ task, label, conflict, external }]
 */
export function dependencyLines(task, getters) {
	const before = [
		...getters.tbPredecessors(task).map(link => ({
			task: link.task,
			label: linkTypeLabel(link.type),
			conflict: linkConflict(link.task, task, link.type, link.gap),
			external: false,
		})),
		...getters.tbNeeds(task).map(other => ({ task: other, label: linkTypeLabel('DEPENDS-ON'), conflict: false, external: true })),
	]
	const after = [
		...getters.tbSuccessors(task).map(link => ({
			task: link.task,
			label: linkTypeLabel(link.type),
			conflict: linkConflict(task, link.task, link.type, link.gap),
			external: false,
		})),
		...getters.tbNeededBy(task).map(other => ({ task: other, label: linkTypeLabel('DEPENDS-ON'), conflict: false, external: true })),
	]
	return { before, after }
}

/**
 * Whether the progress of a task comes from its subtasks
 *
 * @param {object} task The task
 * @param {object} prefs The preferences (tbPrefs)
 * @return {boolean}
 */
export function progressFromSubtasks(task, prefs) {
	return prefs?.autoProgress !== false && previewSubtasks(task).some(sub => sub.status !== 'CANCELLED')
}
