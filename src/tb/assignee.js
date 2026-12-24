/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Assignment of a task to one or several persons.
 *
 * Stored as ATTENDEE of the VTODO, one per person, so other clients (Thunderbird,
 * phones) see participants. The task has one status for all of them. The Nextcloud
 * user id is kept in X-NC-USERID, the person who assigned the task in
 * X-TASKS-BOARD-ASSIGNED-BY. SCHEDULE-AGENT=CLIENT keeps the server from sending
 * invitations. Attendees without X-NC-USERID (from other clients) are left untouched.
 * PARTSTAT follows the status of the task (RFC 5545 and RFC 10051: IN-PROCESS,
 * COMPLETED, FAILED), so other apps see how far the task got.
 */

import ICAL from 'ical.js'

const USER_PARAM = 'x-nc-userid'
const ASSIGNED_BY_PARAM = 'x-tasks-board-assigned-by'

/** Filter value for tasks without assignee */
export const UNASSIGNED = '__unassigned__'

/**
 * @param {string} value Value of the ATTENDEE property
 * @return {string} The e-mail address or ''
 */
function mailOf(value) {
	const match = /^mailto:(.+)$/i.exec(value || '')
	return match ? decodeURIComponent(match[1]) : ''
}

/** PARTSTAT values that say how far the person got */
const PROGRESS_PARTSTATS = ['IN-PROCESS', 'COMPLETED', 'FAILED']

/**
 * The PARTSTAT of an assigned person for a status of the task
 *
 * @param {string|null} status The STATUS of the task
 * @return {string|null} The PARTSTAT, null for "leave it" (cancelled)
 */
export function partstatFor(status) {
	if (PROGRESS_PARTSTATS.includes(status)) {
		return status
	}
	return status === 'CANCELLED' ? null : 'NEEDS-ACTION'
}

/**
 * Sets the PARTSTAT of the assigned persons after the status of the task changed.
 * An answer from another app (e.g. ACCEPTED) stays while the task is not started.
 *
 * @param {ICAL.Component} vtodo The VTODO
 * @return {boolean} Whether something changed
 */
export function syncAssigneePartstat(vtodo) {
	const target = partstatFor(vtodo.getFirstPropertyValue('status'))
	let changed = false
	for (const property of vtodo.getAllProperties('attendee')) {
		if (!property.getParameter(USER_PARAM)) {
			continue
		}
		const current = String(property.getParameter('partstat') || '').toUpperCase()
		if (!target || current === target || (target === 'NEEDS-ACTION' && !PROGRESS_PARTSTATS.includes(current) && current)) {
			continue
		}
		property.setParameter('partstat', target)
		changed = true
	}
	return changed
}

/**
 * Reads the assigned persons of a task
 *
 * @param {ICAL.Component} vtodo The VTODO
 * @return {Array<{uid: string, displayName: string, email: string, assignedBy: string}>} In stored order
 */
export function readAssignees(vtodo) {
	const people = new Map()
	for (const property of vtodo?.getAllProperties('attendee') || []) {
		const uid = String(property.getParameter(USER_PARAM) || '')
		if (uid && !people.has(uid)) {
			people.set(uid, {
				uid,
				displayName: String(property.getParameter('cn') || uid),
				email: mailOf(String(property.getFirstValue() || '')),
				assignedBy: String(property.getParameter(ASSIGNED_BY_PARAM) || ''),
			})
		}
	}
	return [...people.values()]
}

/**
 * Sets the assigned persons of a task. Persons who are assigned already keep their
 * property (who assigned them, their answer from another app).
 *
 * @param {ICAL.Component} vtodo The VTODO
 * @param {Array<{uid: string, displayName: string, email: string, assignedBy: (string|undefined)}>} people The persons, empty to remove all
 * @param {string} assignedBy User id of the person who assigns (if a person brings none along)
 * @return {Array} The assignees as readAssignees() returns them
 */
export function writeAssignees(vtodo, people, assignedBy) {
	const wanted = new Map((people || []).filter(person => person?.uid).map(person => [person.uid, person]))
	const kept = new Set()
	for (const property of vtodo.getAllProperties('attendee')) {
		const uid = String(property.getParameter(USER_PARAM) || '')
		if (!uid) {
			continue
		}
		if (wanted.has(uid) && !kept.has(uid)) {
			kept.add(uid)
		} else {
			vtodo.removeProperty(property)
		}
	}
	for (const person of wanted.values()) {
		if (kept.has(person.uid)) {
			continue
		}
		const property = new ICAL.Property('attendee', vtodo)
		property.setValue(person.email ? 'mailto:' + person.email : 'urn:x-nextcloud:user:' + encodeURIComponent(person.uid))
		property.setParameter('cn', person.displayName || person.uid)
		property.setParameter('cutype', 'INDIVIDUAL')
		property.setParameter('role', 'REQ-PARTICIPANT')
		property.setParameter('partstat', partstatFor(vtodo.getFirstPropertyValue('status')) || 'NEEDS-ACTION')
		property.setParameter('schedule-agent', 'CLIENT')
		property.setParameter(USER_PARAM, person.uid)
		const by = person.assignedBy || assignedBy
		if (by) {
			property.setParameter(ASSIGNED_BY_PARAM, by)
		}
		vtodo.addProperty(property)
	}
	return readAssignees(vtodo)
}

/**
 * The assigned persons of a task model (kept in task._tbAssignees)
 *
 * @param {object} task The task
 * @return {Array}
 */
export function assigneesOf(task) {
	return task?._tbAssignees || []
}

/**
 * The first assigned person, for the places that show only one
 *
 * @param {object} task The task
 * @return {object|null}
 */
export function assigneeOf(task) {
	return assigneesOf(task)[0] || null
}

/**
 * The names of persons for display, sorted
 *
 * @param {Array} people The persons
 * @return {string} Names separated by commas ('' for nobody)
 */
export function peopleLabel(people) {
	return people.map(person => person.displayName || person.uid).sort((a, b) => a.localeCompare(b)).join(', ')
}

/**
 * Key for a set of persons, independent of their order
 *
 * @param {Array} people The persons
 * @return {string} '' for nobody
 */
export function peopleKey(people) {
	return people.map(person => person.uid).sort().join('+')
}

/**
 * The persons of a task after it was dragged from one person to another. Only the
 * person it was dragged from is replaced, the others stay.
 *
 * @param {Array} people The assigned persons
 * @param {object|null} from The person it was dragged from (null: nobody)
 * @param {object|null} to The person it was dropped on (null: nobody)
 * @return {Array}
 */
export function replacePerson(people, from, to) {
	const others = people.filter(person => person.uid !== from?.uid && person.uid !== to?.uid)
	if (!to) {
		return others
	}
	const index = people.findIndex(person => person.uid === from?.uid)
	others.splice(index < 0 ? others.length : index, 0, people.find(person => person.uid === to.uid) || to)
	return others
}

/**
 * Whether a task is assigned to a user (alone or together with others)
 *
 * @param {object} task The task
 * @param {string} uid The user id
 * @return {boolean}
 */
export function isAssignedTo(task, uid) {
	return !!uid && assigneesOf(task).some(person => person.uid === uid)
}

/**
 * Who hears that a task was completed: whoever assigned it and, if several persons
 * share the task, all of them (same rule as AssignmentService::completedRecipients)
 *
 * @param {object} task The task
 * @return {string[]} User ids
 */
export function completedRecipients(task) {
	const people = assigneesOf(task)
	return [...new Set([
		...people.map(person => person.assignedBy),
		...(people.length > 1 ? people.map(person => person.uid) : []),
	])].filter(Boolean)
}

/**
 * Whether a task matches the person filter (empty filter matches everything)
 *
 * @param {object} task The task
 * @param {object} filter The filter of the store ({ tags, tbAssignees })
 * @return {boolean}
 */
export function matchesAssigneeFilter(task, filter) {
	const wanted = filter?.tbAssignees || []
	if (!wanted.length) {
		return true
	}
	return wanted.some(uid => uid === UNASSIGNED ? !assigneesOf(task).length : isAssignedTo(task, uid))
}

/**
 * The persons that appear as assignees in a set of tasks, sorted by name
 *
 * @param {Array} tasks The tasks
 * @return {Array} [{ uid, displayName }]
 */
export function peopleOf(tasks) {
	const people = new Map()
	for (const { uid, displayName } of tasks.flatMap(assigneesOf)) {
		if (!people.has(uid)) {
			people.set(uid, { uid, displayName: displayName || uid })
		}
	}
	return [...people.values()].sort((a, b) => a.displayName.localeCompare(b.displayName))
}
