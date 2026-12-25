/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Comments (status updates) of a task, stored in the task itself: one COMMENT
 * property per comment (RFC 5545 3.8.1.4 allows it several times in a VTODO),
 * with the author and the time as X- parameters:
 *
 *   COMMENT;X-TASKS-BOARD-ID=…;X-TASKS-BOARD-AUTHOR=anna;
 *    X-TASKS-BOARD-AUTHOR-NAME=Anna;X-TASKS-BOARD-CREATED=20261207T101500Z:Text
 *
 * Mentioned persons are listed in X-TASKS-BOARD-MENTIONS (see mentions.js).
 * Other apps show the text only. COMMENT properties of other apps (without
 * these parameters) are shown without author and time and cannot be changed.
 */

import { plainLines } from './markdown.js'
import { decodeMentions, encodeMentions, keptMentions } from './mentions.js'
import moment from '@nextcloud/moment'
import ICAL from 'ical.js'
import { toRaw } from 'vue'

export const COMMENT_ID = 'x-tasks-board-id'
export const COMMENT_AUTHOR = 'x-tasks-board-author'
export const COMMENT_AUTHOR_NAME = 'x-tasks-board-author-name'
export const COMMENT_CREATED = 'x-tasks-board-created'
export const COMMENT_EDITED = 'x-tasks-board-edited'
export const COMMENT_MENTIONS = 'x-tasks-board-mentions'

/** Most characters of a comment */
export const COMMENT_MAX_LENGTH = 10000

const STAMP = 'YYYYMMDD[T]HHmmss[Z]'

/**
 * @param {string|undefined} value A time as stored (UTC)
 * @return {string|null} The time as ISO string, null if missing or invalid
 */
function readStamp(value) {
	if (!value) {
		return null
	}
	const time = moment.utc(String(value), STAMP, true)
	return time.isValid() ? time.toISOString() : null
}

/**
 * @param {Date|moment|string} time A time
 * @return {string} The time as stored (UTC)
 */
function writeStamp(time) {
	return moment(time).utc().format(STAMP)
}

/**
 * A new id for a comment
 *
 * @return {string}
 */
export function commentId() {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/**
 * Cleans the text of a comment: no spaces around it, Windows line ends, limited length
 *
 * @param {string} text The text
 * @return {string}
 */
export function cleanComment(text) {
	return String(text || '').replace(/\r\n?/g, '\n').trim().slice(0, COMMENT_MAX_LENGTH)
}

/**
 * The comments of a task, newest first. Comments without a time (other apps) come last.
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 * @return {Array<{id: string, own: boolean, author: (string|null), authorName: string, created: (string|null), edited: (string|null), text: string}>}
 *   own: written by Tasks Board (has an id); id of other comments: "other-<n>"
 */
export function readComments(vtodo) {
	const comments = []
	let other = 0
	for (const property of toRaw(vtodo).getAllProperties('comment')) {
		const text = String(property.getFirstValue() ?? '')
		const id = property.getParameter(COMMENT_ID)
		const mentions = id ? keptMentions(text, decodeMentions(property.getParameter(COMMENT_MENTIONS))) : []
		comments.push({
			...(mentions.length ? { mentions } : {}),
			id: id ? String(id) : 'other-' + other++,
			own: !!id,
			author: id ? String(property.getParameter(COMMENT_AUTHOR) || '') || null : null,
			authorName: id ? String(property.getParameter(COMMENT_AUTHOR_NAME) || '') : '',
			created: id ? readStamp(property.getParameter(COMMENT_CREATED)) : null,
			edited: id ? readStamp(property.getParameter(COMMENT_EDITED)) : null,
			text,
		})
	}
	return sortComments(comments)
}

/**
 * Sorts comments newest first; without a time last, in their order
 *
 * @param {Array} comments The comments
 * @return {Array}
 */
export function sortComments(comments) {
	return comments
		.map((comment, index) => ({ comment, index }))
		.sort((a, b) => {
			const ta = a.comment.created ? Date.parse(a.comment.created) : null
			const tb = b.comment.created ? Date.parse(b.comment.created) : null
			if (ta !== null && tb !== null && ta !== tb) {
				return tb - ta
			}
			if ((ta === null) !== (tb === null)) {
				return ta === null ? 1 : -1
			}
			// Same time: the one added later first
			return b.index - a.index
		})
		.map(({ comment }) => comment)
}

/**
 * The COMMENT property with an id
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 * @param {string} id The id
 * @return {object|null}
 */
function findProperty(vtodo, id) {
	return toRaw(vtodo).getAllProperties('comment').find(property => String(property.getParameter(COMMENT_ID) || '') === id) || null
}

/**
 * Keeps those mentions in the property that the text has
 *
 * @param {object} property The COMMENT property
 * @param {Array<{uid: string, label: string}>} mentions Who was chosen
 */
function writeMentions(property, mentions) {
	const kept = keptMentions(String(property.getFirstValue() ?? ''), mentions)
	if (kept.length) {
		property.setParameter(COMMENT_MENTIONS, encodeMentions(kept))
	} else {
		property.removeParameter(COMMENT_MENTIONS)
	}
}

/**
 * Adds a comment
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 * @param {object} comment The comment
 * @param {string} comment.text The text
 * @param {string} comment.author User id of the author
 * @param {string} comment.authorName Display name of the author
 * @param {string} comment.id The id (default: a new one)
 * @param {Date|moment|string} comment.created The time (default: now)
 * @param {Array<{uid: string, label: string}>} comment.mentions Who was chosen with "@"
 * @return {object|null} The comment as readComments() returns it, null for an empty text
 */
export function addComment(vtodo, { text, author, authorName = '', id = commentId(), created = new Date(), mentions = [] }) {
	const clean = cleanComment(text)
	if (!clean) {
		return null
	}
	// Ids are unique within a task (a copy of a comment from a conflict is not added twice)
	if (findProperty(vtodo, id)) {
		return readComments(vtodo).find(comment => comment.id === id) || null
	}
	const property = new ICAL.Property('comment')
	property.setParameter(COMMENT_ID, id)
	property.setParameter(COMMENT_AUTHOR, author)
	if (authorName) {
		property.setParameter(COMMENT_AUTHOR_NAME, authorName)
	}
	property.setParameter(COMMENT_CREATED, writeStamp(created))
	property.setValue(clean)
	writeMentions(property, mentions)
	toRaw(vtodo).addProperty(property)
	return readComments(vtodo).find(comment => comment.id === id) || null
}

/**
 * Changes the text of a comment written by Tasks Board
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 * @param {string} id The id
 * @param {string} text The new text (empty: nothing changes)
 * @param {Date|moment|string} edited The time of the change
 * @param {Array<{uid: string, label: string}>} [mentions] Who was chosen with "@" (default: as stored)
 * @return {boolean} Whether the comment was changed
 */
export function editComment(vtodo, id, text, edited = new Date(), mentions = null) {
	const property = findProperty(vtodo, id)
	const clean = cleanComment(text)
	if (!property || !clean) {
		return false
	}
	if (String(property.getFirstValue() ?? '') === clean) {
		return false
	}
	const chosen = mentions || decodeMentions(property.getParameter(COMMENT_MENTIONS))
	property.setValue(clean)
	writeMentions(property, chosen)
	property.setParameter(COMMENT_EDITED, writeStamp(edited))
	return true
}

/**
 * Removes a comment written by Tasks Board
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 * @param {string} id The id
 * @return {boolean} Whether the comment was removed
 */
export function removeComment(vtodo, id) {
	const property = findProperty(vtodo, id)
	if (!property) {
		return false
	}
	toRaw(vtodo).removeProperty(property)
	return true
}

/**
 * Removes all comments (copies of a task: duplicate, template)
 *
 * @param {object} vtodo The VTODO (ICAL.js)
 */
export function removeAllComments(vtodo) {
	toRaw(vtodo).removeAllProperties('comment')
}

/**
 * Whether a person may change or remove a comment: only the author, only comments of Tasks Board.
 * This only guides the interface, CalDAV cannot enforce it.
 *
 * @param {object} comment The comment
 * @param {string|null} uid User id of the person
 * @return {boolean}
 */
export function canChangeComment(comment, uid) {
	return !!comment?.own && !!uid && comment.author === uid
}

/**
 * The newest comment of a task model (kept in task._tbComments, newest first)
 *
 * @param {object} task The task
 * @return {object|null}
 */
export function latestComment(task) {
	return task?._tbComments?.[0] || null
}

/**
 * The beginning of a comment on one line, without markdown (board card, table, tooltips)
 *
 * @param {string} text The comment
 * @param {number} max Most characters
 * @return {string}
 */
export function commentLine(text, max = 120) {
	const line = plainLines(String(text || '')).join(' ').replace(/\s+/g, ' ').trim()
	return line.length > max ? line.slice(0, max - 1).trimEnd() + '…' : line
}

/**
 * Who wrote a comment, for the line under a card or in a tooltip
 *
 * @param {object} comment The comment
 * @param {string} otherApp Text for comments written in another app
 * @return {string}
 */
export function commentAuthor(comment, otherApp) {
	if (!comment?.own) {
		return otherApp
	}
	return comment.authorName || comment.author || ''
}
