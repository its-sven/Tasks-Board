/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { addComment, canChangeComment, cleanComment, commentAuthor, commentLine, editComment, latestComment, readComments, removeAllComments, removeComment } from '../../../../src/tb/comments.js'

import ICAL from 'ical.js'

import { describe, expect, it } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

/**
 * The VTODO after writing the task to text and reading it again (as the server stores it)
 *
 * @param {object} task The task
 * @return {object} The VTODO (ICAL.js)
 */
function roundTrip(task) {
	return new ICAL.Component(ICAL.parse(task.vCalendar.toString())).getFirstSubcomponent('vtodo')
}

describe('comments', () => {
	it('stores author, name and time with the text and reads them again, newest first', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a' })
		addComment(task.vtodo, { text: 'Erster Stand', author: 'anna', authorName: 'Anna', id: 'c1', created: '2026-12-07T09:00:00Z' })
		addComment(task.vtodo, { text: 'Zweiter Stand', author: 'max', authorName: 'Max', id: 'c2', created: '2026-12-07T10:15:00Z' })
		const comments = readComments(roundTrip(task))
		expect(comments.map(comment => comment.id)).toEqual(['c2', 'c1'])
		expect(comments[0]).toEqual({ id: 'c2', own: true, author: 'max', authorName: 'Max', created: '2026-12-07T10:15:00.000Z', edited: null, text: 'Zweiter Stand' })
		expect(task.vCalendar.toString().replace(/\r\n /g, '')).toContain('COMMENT;X-TASKS-BOARD-ID=c2;X-TASKS-BOARD-AUTHOR=max;X-TASKS-BOARD-AUTHOR-NAME=Max;X-TASKS-BOARD-CREATED=20261207T101500Z:Zweiter Stand')
	})

	it('keeps commas, semicolons, colons, line breaks and quotes intact', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a' })
		const text = 'Termin: Mo, 9 Uhr; danach\nzweite Zeile mit "Zitat" und \\ Strich'
		addComment(task.vtodo, { text, author: 'anna', authorName: 'Müller, "Anna"; Team: A', id: 'c1' })
		const [comment] = readComments(roundTrip(task))
		expect(comment.text).toBe(text)
		expect(comment.authorName).toBe('Müller, "Anna"; Team: A')
	})

	it('changes and removes only comments of Tasks Board', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a', lines: ['COMMENT:From another app'] })
		addComment(task.vtodo, { text: 'Stand', author: 'anna', id: 'c1', created: '2026-12-07T09:00:00Z' })
		expect(editComment(task.vtodo, 'c1', ' Neuer Stand ', '2026-12-07T11:00:00Z')).toBe(true)
		expect(editComment(task.vtodo, 'c1', 'Neuer Stand')).toBe(false)
		expect(editComment(task.vtodo, 'other-0', 'x')).toBe(false)
		let comments = readComments(roundTrip(task))
		expect(comments.map(comment => [comment.id, comment.own, comment.text, comment.edited]))
			.toEqual([['c1', true, 'Neuer Stand', '2026-12-07T11:00:00.000Z'], ['other-0', false, 'From another app', null]])
		expect(removeComment(task.vtodo, 'other-0')).toBe(false)
		expect(removeComment(task.vtodo, 'c1')).toBe(true)
		comments = readComments(task.vtodo)
		expect(comments.map(comment => comment.id)).toEqual(['other-0'])
		removeAllComments(task.vtodo)
		expect(readComments(task.vtodo)).toEqual([])
	})

	it('adds no empty comments and no comment twice', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a' })
		expect(addComment(task.vtodo, { text: '  \n ', author: 'anna' })).toBeNull()
		addComment(task.vtodo, { text: 'Stand', author: 'anna', id: 'c1' })
		addComment(task.vtodo, { text: 'Stand', author: 'anna', id: 'c1' })
		expect(readComments(task.vtodo)).toHaveLength(1)
		expect(cleanComment('a\r\nb\rc')).toBe('a\nb\nc')
	})

	it('lets only the author change a comment', () => {
		const own = { own: true, author: 'anna' }
		expect(canChangeComment(own, 'anna')).toBe(true)
		expect(canChangeComment(own, 'max')).toBe(false)
		expect(canChangeComment({ own: false, author: null }, 'anna')).toBe(false)
		expect(canChangeComment(own, null)).toBe(false)
	})

	it('shows the newest comment on one line with its author', () => {
		expect(latestComment({ _tbComments: [{ text: 'new' }, { text: 'old' }] }).text).toBe('new')
		expect(latestComment({ _tbComments: [] })).toBeNull()
		expect(latestComment(null)).toBeNull()
		expect(commentLine('  Waiting for\n\nthe   offer ')).toBe('Waiting for the offer')
		expect(commentLine('Parts **ordered**, see [offer](https://example.com)\n- [x] delivery')).toBe('Parts ordered, see offer delivery')
		expect(commentLine('x'.repeat(200), 50)).toHaveLength(50)
		expect(commentLine('x'.repeat(200), 50).endsWith('…')).toBe(true)
		expect(commentAuthor({ own: true, author: 'anna', authorName: 'Anna' }, 'Other app')).toBe('Anna')
		expect(commentAuthor({ own: true, author: 'anna', authorName: '' }, 'Other app')).toBe('anna')
		expect(commentAuthor({ own: false }, 'Other app')).toBe('Other app')
	})
})
