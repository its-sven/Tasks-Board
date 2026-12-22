/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * "Edit where you tapped": maps a position in the rendered note to the
 * markdown source and keeps that line at the same height on screen.
 */

/**
 * Blanks out source parts that are not visible text, keeping all positions
 *
 * @param {string} source Lines of one block
 * @return {string} Same length
 */
function visibleOnly(source) {
	const blank = match => ' '.repeat(match.length)
	return source
		.replace(/^[ \t]*(```|~~~).*$/gm, blank)
		.replace(/^(?:[ \t]*>)*[ \t]*(?:#{1,6}[ \t]+|(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?/gm, blank)
		.replace(/\]\((?:[^()\n]|\([^()\n]*\))*\)/g, blank)
}

/**
 * @param {string} text The markdown
 * @param {number} startLine First source line of the clicked block
 * @param {number} endLine Line after the block
 * @param {string} before Rendered text of the block before the click
 * @param {string} after Rendered text of the block after the click
 * @return {number} Cursor position in the markdown
 */
export function sourceOffset(text, startLine, endLine, before, after = '') {
	const lines = text.split('\n')
	const start = lines.slice(0, startLine).reduce((sum, line) => sum + line.length + 1, 0)
	const segment = visibleOnly(lines.slice(startLine, endLine).join('\n'))
	let position = 0
	for (const char of before) {
		const found = /\s/.test(char) ? -1 : segment.indexOf(char, position)
		if (found !== -1) {
			position = found + 1
		}
	}
	// At the start of a word: in front of that word, not behind the one before
	const next = after.charAt(0)
	if (next && !/\s/.test(next) && (!before || /\s$/.test(before))) {
		const found = segment.indexOf(next, position)
		if (found !== -1) {
			position = found
		}
	}
	return Math.min(start + position, text.length)
}

/**
 * The position in the source and the height on screen of a click in the rendered note
 *
 * @param {HTMLElement} viewer The rendered note
 * @param {string} text The markdown
 * @param {number} x Click position
 * @param {number} y Click position
 * @return {{offset: number, top: number}}
 */
export function clickTarget(viewer, text, x, y) {
	const position = document.caretPositionFromPoint?.(x, y)
	const range = position ? document.createRange() : document.caretRangeFromPoint?.(x, y)
	if (position) {
		range.setStart(position.offsetNode, position.offset)
	}
	const node = range?.startContainer
	const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node
	let block = element?.closest('[data-line]')

	if (block && viewer.contains(block)) {
		const before = document.createRange()
		before.setStart(block, 0)
		before.setEnd(node, range.startOffset)
		const all = block.textContent
		const seen = before.toString()
		const [from, to] = block.dataset.line.split(',').map(Number)
		// At a line break the cursor may belong to the line above: trust the tap then
		const rect = [...range.getClientRects()].find(entry => y >= entry.top && y <= entry.bottom)
		return { offset: sourceOffset(text, from, to, seen, all.slice(seen.length)), top: rect?.top ?? y - 10 }
	}
	// Between or below the blocks: end of the block above
	block = [...viewer.querySelectorAll('[data-line]')].filter(entry => entry.getBoundingClientRect().top <= y).pop()
	if (!block) {
		return { offset: 0, top: y }
	}
	const [from, to] = block.dataset.line.split(',').map(Number)
	const lines = text.split('\n').slice(0, to)
	while (lines.length > from + 1 && !lines[lines.length - 1].trim()) {
		lines.pop()
	}
	return { offset: lines.join('\n').length, top: y - 10 }
}

/**
 * Height of a cursor position within a textarea, measured with a copy of it
 *
 * @param {HTMLTextAreaElement} textarea The editor
 * @param {number} offset Cursor position
 * @return {number} Top of that line on screen
 */
export function caretTop(textarea, offset) {
	const style = window.getComputedStyle(textarea)
	const mirror = document.createElement('div')
	for (const property of ['boxSizing', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'textIndent', 'tabSize', 'wordSpacing', 'overflowWrap', 'wordBreak']) {
		mirror.style[property] = style[property]
	}
	Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', width: textarea.clientWidth + 'px', top: '0', left: '0' })
	mirror.textContent = textarea.value.slice(0, offset)
	const marker = document.createElement('span')
	marker.textContent = textarea.value.slice(offset).split(/\s/)[0] || '.'
	mirror.appendChild(marker)
	textarea.parentElement.appendChild(mirror)
	const top = marker.offsetTop
	mirror.remove()
	return textarea.getBoundingClientRect().top + textarea.clientTop + top
}

/**
 * Scrolls so that the line of the cursor is at the wanted height. Where there
 * is not enough to scroll, room is added below the editor.
 *
 * @param {HTMLTextAreaElement} textarea The editor
 * @param {number} offset Cursor position
 * @param {number} top Wanted height on screen
 */
export function keepLineAt(textarea, offset, top) {
	const editor = textarea.parentElement
	editor.style.paddingBottom = '100vh'
	const scroller = scrollParent(textarea)
	if (scroller) {
		scroller.scrollTop += caretTop(textarea, offset) - top
		const room = parseFloat(editor.style.paddingBottom) / 100 * window.innerHeight
		const needed = scroller.scrollTop + scroller.clientHeight - (scroller.scrollHeight - room)
		editor.style.paddingBottom = Math.max(0, Math.ceil(needed)) + 'px'
	} else {
		editor.style.paddingBottom = ''
	}
}

/**
 * @param {HTMLElement} element Any element
 * @return {HTMLElement|null} The nearest ancestor that scrolls
 */
export function scrollParent(element) {
	for (let node = element?.parentElement; node; node = node.parentElement) {
		if (node.scrollHeight > node.clientHeight && /(auto|scroll)/.test(window.getComputedStyle(node).overflowY)) {
			return node
		}
	}
	return null
}
