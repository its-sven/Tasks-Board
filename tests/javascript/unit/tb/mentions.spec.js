/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { addComment, editComment, readComments } from '../../../../src/tb/comments.js'
import { decodeMentions, encodeMentions, findMentions, insertMention, keptMentions, matchPeople, mentionLabel, mentionQuery, renderComment } from '../../../../src/tb/mentions.js'

import ICAL from 'ical.js'

import { describe, expect, it } from 'vitest'

import { makeCalendar, makeTask } from './helpers.js'

const anna = { uid: 'anna', displayName: 'Anna Müller', email: 'anna@example.com' }
const anna2 = { uid: 'anna two@example.com', displayName: 'Anna Müller', email: '' }
const max = { uid: 'max', displayName: 'Max', email: '' }

describe('the @ query while typing', () => {
	it('starts at an @ after a space, a line break, a bracket or at the start', () => {
		expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' })
		expect(mentionQuery('Hallo @an', 9)).toEqual({ start: 6, query: 'an' })
		expect(mentionQuery('a\n(@Anna Mü', 11)).toEqual({ start: 3, query: 'Anna Mü' })
		expect(mentionQuery('**@ma', 5)).toEqual({ start: 2, query: 'ma' })
	})

	it('ignores e-mail addresses and text after a line break', () => {
		expect(mentionQuery('write to anna@exa', 17)).toBeNull()
		expect(mentionQuery('a.b+@x', 6)).toBeNull()
		expect(mentionQuery('@max\nmore', 9)).toBeNull()
		expect(mentionQuery('@ max', 5)).toBeNull()
		expect(mentionQuery('no at', 5)).toBeNull()
		expect(mentionQuery('@' + 'x'.repeat(60), 61)).toBeNull()
	})

	it('finds persons by the start of a name part or the user id', () => {
		const people = [anna, anna2, max]
		expect(matchPeople(people, '')).toEqual(people)
		expect(matchPeople(people, 'mül')).toEqual([anna, anna2])
		expect(matchPeople(people, 'anna two')).toEqual([anna2])
		expect(matchPeople(people, 'MA')).toEqual([max])
		expect(matchPeople(people, 'nna')).toEqual([])
	})
})

describe('inserting a mention', () => {
	it('uses the name, with the user id where two persons have the same name', () => {
		expect(mentionLabel(max, [anna, anna2, max])).toBe('Max')
		expect(mentionLabel(anna, [anna, anna2, max])).toBe('Anna Müller (anna)')
		expect(mentionLabel(anna2, [anna, anna2])).toBe('Anna Müller (anna two@example.com)')
		// The name is already used in this comment for somebody else
		expect(mentionLabel(anna, [anna], [{ uid: 'gone', label: 'Anna Müller' }])).toBe('Anna Müller (anna)')
	})

	it('replaces the query and puts the cursor behind it', () => {
		expect(insertMention('Hi @an!', 3, 6, 'Anna Müller')).toEqual({ text: 'Hi @Anna Müller !', caret: 16 })
		expect(insertMention('@ma and', 0, 3, 'Max')).toEqual({ text: '@Max and', caret: 5 })
	})
})

describe('which mentions a text has', () => {
	const mentions = [{ uid: 'a', label: 'Anna' }, { uid: 'am', label: 'Anna Müller' }, { uid: 'x', label: 'example' }]

	it('takes the longest name and only whole words', () => {
		expect(findMentions('@Anna Müller and @Anna.', mentions).map(found => found.mention.uid)).toEqual(['am', 'a'])
		expect(findMentions('@Annabel @Anna-Lena', mentions)).toEqual([])
	})

	it('never reads an e-mail address as a mention', () => {
		expect(findMentions('max@example and a@Anna', mentions)).toEqual([])
		expect(findMentions('@example.com', mentions)).toEqual([])
	})

	it('keeps only the persons who are still in the text, each once', () => {
		expect(keptMentions('@Anna @Anna', [...mentions, mentions[0]])).toEqual([mentions[0]])
		expect(keptMentions('nobody', mentions)).toEqual([])
	})
})

describe('mentions in the task', () => {
	const odd = [{ uid: 'max mustermann', label: 'Max "M"; Muster, Jr: A=1' }, { uid: "o'neil+x@example.com", label: "O'Neil" }, { uid: 'ü%20', label: 'Ü' }]
	const text = '@Max "M"; Muster, Jr: A=1 and @O\'Neil, @Ü'

	it('encodes any user id and name', () => {
		const stored = encodeMentions(odd)
		expect(stored).not.toMatch(/[;,:"]/)
		expect(decodeMentions(stored)).toEqual(odd)
		expect(decodeMentions('broken =x y= %E0%A4%A=z')).toEqual([])
	})

	it('are kept next to the plain text of the comment', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a' })
		addComment(task.vtodo, { text, author: 'anna', id: 'c1', mentions: odd })
		const stored = task.vCalendar.toString()
		const vtodo = new ICAL.Component(ICAL.parse(stored)).getFirstSubcomponent('vtodo')
		const [comment] = readComments(vtodo)
		expect(comment.text).toBe(text)
		expect(comment.mentions).toEqual(odd)
		expect(stored.replace(/\r\n /g, '')).toContain('X-TASKS-BOARD-MENTIONS=')
	})

	it('change with the text', () => {
		const task = makeTask(makeCalendar('work'), { uid: 'a' })
		addComment(task.vtodo, { text: 'Hi @Max', author: 'anna', id: 'c1', mentions: [{ uid: 'max', label: 'Max' }] })
		expect(editComment(task.vtodo, 'c1', 'Hi all', new Date(), [{ uid: 'max', label: 'Max' }])).toBe(true)
		expect(readComments(task.vtodo)[0].mentions).toBeUndefined()
		expect(task.vCalendar.toString()).not.toContain('MENTIONS')
	})
})

describe('showing a comment', () => {
	/**
	 * @param {string} html HTML
	 * @return {HTMLElement} The element with this content
	 */
	const element = html => {
		const div = document.createElement('div')
		div.innerHTML = html
		return div
	}

	it('highlights the mentioned names, also with markdown characters in them', () => {
		const mentions = [{ uid: 'm', label: 'max_*m*_' }]
		const shown = element(renderComment('Hi @max_*m*_ **now**', mentions))
		expect(shown.querySelector('.tb-mention').textContent).toBe('@max_*m*_')
		expect(shown.querySelector('.tb-mention').getAttribute('title')).toBe('m')
		expect(shown.querySelector('strong').textContent).toBe('now')
	})

	it('highlights nothing in old comments and e-mail addresses', () => {
		expect(element(renderComment('@Max max@example.com')).querySelector('.tb-mention')).toBeNull()
		const shown = element(renderComment('max@Max.de', [{ uid: 'max', label: 'Max' }]))
		expect(shown.querySelector('.tb-mention')).toBeNull()
		expect(shown.textContent.trim()).toBe('max@Max.de')
	})

	it('leaves code and link texts as typed', () => {
		const mentions = [{ uid: 'max', label: 'Max' }]
		const shown = element(renderComment('`@Max` [@Max](https://example.com) [x](https://example.com "@Max")', mentions))
		expect(shown.querySelector('.tb-mention')).toBeNull()
		expect(shown.querySelector('code').textContent).toBe('@Max')
		expect(shown.querySelectorAll('a')[1].getAttribute('title')).toBe('@Max')
	})

	it('cannot bring HTML into the page', () => {
		const label = '<img src=x onerror=alert(1)>'
		const shown = element(renderComment('@' + label, [{ uid: '"><script>alert(1)</script>', label }]))
		expect(shown.querySelector('img, script')).toBeNull()
		expect(shown.querySelector('.tb-mention').textContent).toBe('@' + label)
	})
})
