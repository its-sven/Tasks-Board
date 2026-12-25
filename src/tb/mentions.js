/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Mentions with "@" in comments. The comment stays plain text with "@Name" in it, so
 * other apps can read it. Who is meant is kept next to it, in a parameter of
 * the same COMMENT property (see comments.js):
 *
 *   X-TASKS-BOARD-MENTIONS=<user id>=<name as written> <user id>=<name>…
 *
 * Both parts are percent-encoded, so any user id and name can be stored. Only
 * the persons listed there are mentions: an "@" in an older comment, in an
 * e-mail address or typed without choosing a person stays plain text.
 * lib/Service/Mentions.php reads the same on the server.
 */

import { escapeHtml, renderReadOnly } from './markdown.js'

/** Most characters of a name searched for after the "@" */
const QUERY_MAX = 50

/** Characters after which an "@" belongs to a word or an address, not to a mention */
const BEFORE = /[\p{L}\p{M}\p{N}._+\-@/\\%=]/u

/** What may not follow a name: it goes on, or it is a domain */
const AFTER = /^(?:[\p{L}\p{M}\p{N}_-]|\.[\p{L}\p{N}])/u

/** Marks around a mention while the markdown is rendered (private use area) */
const MARKS = /[\uE000\uE001]/g
const PLACEHOLDER = /(?:\uE000|%EE%80%80)(\d+)(?:\uE001|%EE%80%81)/g

/**
 * Whether an "@" at this place can start a mention
 *
 * @param {string} text The text
 * @param {number} at Position of the "@"
 * @return {boolean}
 */
function startsHere(text, at) {
	return at === 0 || !BEFORE.test(text[at - 1])
}

/**
 * The "@…" being typed before the cursor
 *
 * @param {string} text The text
 * @param {number} caret Position of the cursor
 * @return {{start: number, query: string}|null} Position of the "@" and what was typed after it
 */
export function mentionQuery(text, caret) {
	const before = text.slice(0, caret)
	const start = before.lastIndexOf('@')
	if (start < 0 || !startsHere(before, start)) {
		return null
	}
	const query = before.slice(start + 1)
	if (query.length > QUERY_MAX || /^\s|\n/.test(query)) {
		return null
	}
	return { start, query }
}

/**
 * The persons who match what was typed: start of the name, of a part of it or of the user id
 *
 * @param {Array<{uid: string, displayName: string}>} people The persons
 * @param {string} query What was typed
 * @return {Array}
 */
export function matchPeople(people, query) {
	const typed = query.toLocaleLowerCase()
	return people.filter(person => {
		const name = String(person.displayName || person.uid).toLocaleLowerCase()
		return (' ' + name).includes(' ' + typed)
			|| name.includes('-' + typed)
			|| name.includes('(' + typed)
			|| person.uid.toLocaleLowerCase().startsWith(typed)
	})
}

/**
 * How a person is written in a comment: the name, with the user id if the name
 * alone would not say who is meant
 *
 * @param {{uid: string, displayName: string}} person The person
 * @param {Array} people Everyone who can be mentioned
 * @param {Array<{uid: string, label: string}>} mentions The mentions the comment already has
 * @return {string}
 */
export function mentionLabel(person, people, mentions = []) {
	const name = String(person.displayName || person.uid)
	const taken = people.some(other => other.uid !== person.uid && String(other.displayName || other.uid).toLocaleLowerCase() === name.toLocaleLowerCase())
		|| mentions.some(mention => mention.uid !== person.uid && mention.label === name)
	return taken ? `${name} (${person.uid})` : name
}

/**
 * Replaces the typed query by the mention
 *
 * @param {string} text The text
 * @param {number} start Position of the "@"
 * @param {number} caret Position of the cursor
 * @param {string} label The name to write
 * @return {{text: string, caret: number}} The new text and cursor position (behind the space after the name)
 */
export function insertMention(text, start, caret, label) {
	const rest = text.slice(caret)
	const head = text.slice(0, start) + '@' + label
	return { text: head + (rest.startsWith(' ') ? '' : ' ') + rest, caret: head.length + 1 }
}

/**
 * The places in a text where one of the persons is mentioned. The longest name
 * wins, so "Anna" is not found inside "@Anna Müller".
 *
 * @param {string} text The text
 * @param {Array<{uid: string, label: string}>} mentions The persons
 * @return {Array<{start: number, end: number, mention: object}>}
 */
export function findMentions(text, mentions) {
	const byLength = [...mentions].sort((a, b) => b.label.length - a.label.length)
	const found = []
	for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
		if (!startsHere(text, at) || (found.length && at < found[found.length - 1].end)) {
			continue
		}
		const mention = byLength.find(({ label }) => text.startsWith(label, at + 1) && !AFTER.test(text.slice(at + 1 + label.length, at + 3 + label.length)))
		if (mention) {
			found.push({ start: at, end: at + 1 + mention.label.length, mention })
		}
	}
	return found
}

/**
 * The persons who are (still) mentioned in the text, each once
 *
 * @param {string} text The text
 * @param {Array<{uid: string, label: string}>} mentions Who was chosen
 * @return {Array<{uid: string, label: string}>}
 */
export function keptMentions(text, mentions) {
	const kept = new Map()
	for (const { mention } of findMentions(text, mentions)) {
		if (!kept.has(mention.uid)) {
			kept.set(mention.uid, mention)
		}
	}
	return [...kept.values()]
}

/**
 * @param {Array<{uid: string, label: string}>} mentions The mentions
 * @return {string} As stored in the parameter
 */
export function encodeMentions(mentions) {
	return mentions.map(({ uid, label }) => encodeURIComponent(uid) + '=' + encodeURIComponent(label)).join(' ')
}

/**
 * @param {string|undefined} value The stored parameter
 * @return {Array<{uid: string, label: string}>} Broken entries are left out
 */
export function decodeMentions(value) {
	const mentions = []
	for (const entry of String(value || '').split(' ')) {
		const parts = entry.split('=')
		if (parts.length !== 2 || !parts[0] || !parts[1]) {
			continue
		}
		try {
			mentions.push({ uid: decodeURIComponent(parts[0]), label: decodeURIComponent(parts[1]) })
		} catch {
			// Not written by Tasks Board
		}
	}
	return mentions
}

/**
 * A comment as HTML with the mentions highlighted. The names are taken out
 * before the markdown is rendered and put back as text afterwards, so neither
 * markdown nor HTML in a name has any effect.
 *
 * @param {string} text The comment
 * @param {Array<{uid: string, label: string}>} mentions The mentions of the comment
 * @return {string} HTML
 */
export function renderComment(text, mentions = []) {
	const source = String(text || '').replace(MARKS, '')
	const found = findMentions(source, mentions)
	if (!found.length) {
		return renderReadOnly(source)
	}
	let marked = ''
	let end = 0
	found.forEach((place, index) => {
		marked += source.slice(end, place.start) + '\uE000' + index + '\uE001'
		end = place.end
	})
	const template = document.createElement('template')
	template.innerHTML = renderReadOnly(marked + source.slice(end))

	const written = (match, index) => found[index] ? '@' + found[index].mention.label : ''
	for (const element of template.content.querySelectorAll('*')) {
		for (const { name, value } of [...element.attributes]) {
			if (value.search(PLACEHOLDER) >= 0) {
				element.setAttribute(name, value.replace(PLACEHOLDER, written))
			}
		}
	}
	const walker = document.createTreeWalker(template.content, 4 /* NodeFilter.SHOW_TEXT */)
	const nodes = []
	while (walker.nextNode()) {
		nodes.push(walker.currentNode)
	}
	for (const node of nodes) {
		if (node.data.search(PLACEHOLDER) < 0) {
			continue
		}
		// As typed in code and in the text of links
		if (node.parentElement?.closest('a, code, pre')) {
			node.data = node.data.replace(PLACEHOLDER, written)
			continue
		}
		const holder = document.createElement('template')
		holder.innerHTML = escapeHtml(node.data).replace(PLACEHOLDER, (match, index) => found[index]
			? `<span class="tb-mention" title="${escapeHtml(found[index].mention.uid)}">${escapeHtml(written(match, index))}</span>`
			: '')
		node.replaceWith(holder.content)
	}
	return template.innerHTML
}
