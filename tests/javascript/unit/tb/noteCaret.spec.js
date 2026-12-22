/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { renderNote } from '../../../../src/tb/markdown.js'
import { sourceOffset } from '../../../../src/tb/noteCaret.js'

describe('sourceOffset', () => {
	const note = '# Plan\n\n- [x] Zelt **groß** holen\n\nsiehe [Wetter](https://example.org/a) an'
	const at = needle => note.indexOf(needle)

	it('finds the tapped place behind markdown syntax', () => {
		expect(sourceOffset(note, 0, 1, 'Pl', 'an')).toBe(at('an\n'))
		expect(sourceOffset(note, 2, 3, 'Zelt ', 'groß holen')).toBe(at('groß'))
		expect(sourceOffset(note, 2, 3, 'Zelt gr', 'oß holen')).toBe(at('oß'))
		expect(sourceOffset(note, 4, 5, 'siehe Wetter ', 'an')).toBe(note.length - 2)
	})

	it('stays inside the text', () => {
		expect(sourceOffset(note, 0, 1, '', 'Plan')).toBe(2)
		expect(sourceOffset('a', 0, 1, 'abc')).toBe(1)
	})
})

describe('renderNote with source lines', () => {
	it('marks blocks only when asked', () => {
		expect(renderNote('a\n\nb', { lines: true })).toContain('<p data-line="2,3">b</p>')
		expect(renderNote('a')).not.toContain('data-line')
	})
})
