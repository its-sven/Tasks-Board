/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { dragOrigin, restoreDragged } from '../../../../src/tb/sortable.js'

/**
 * @param {string[]} ids Ids of the children
 * @return {HTMLElement} A list with one li per id
 */
function list(ids) {
	const ul = document.createElement('ul')
	for (const id of ids) {
		const li = document.createElement('li')
		li.id = id
		ul.appendChild(li)
	}
	return ul
}

const order = (parent) => [...parent.children].map(child => child.id)

describe('restoreDragged', () => {
	it('puts a moved element back before its old neighbour', () => {
		const from = list(['a', 'b', 'c'])
		const to = list(['x'])
		const item = from.children[1]
		const origin = dragOrigin(item)
		to.appendChild(item)
		restoreDragged(origin, item)
		expect(order(from)).toEqual(['a', 'b', 'c'])
		expect(order(to)).toEqual(['x'])
	})

	it('puts the last element back at the end, also when its neighbour moved away', () => {
		const from = list(['a', 'b'])
		const item = from.children[1]
		const origin = dragOrigin(item)
		from.insertBefore(item, from.children[0])
		restoreDragged(origin, item)
		expect(order(from)).toEqual(['a', 'b'])

		const other = list(['a', 'b', 'c'])
		const moved = other.children[1]
		const start = dragOrigin(moved)
		list([]).appendChild(other.children[2])
		restoreDragged(start, moved)
		expect(order(other)).toEqual(['a', 'b'])
	})

	it('removes the element without a matching origin, unless told not to', () => {
		const from = list(['a', 'b'])
		const item = from.children[0]
		restoreDragged(null, item)
		expect(order(from)).toEqual(['b'])

		const keep = list(['a'])
		restoreDragged(dragOrigin(list(['z']).children[0]), keep.children[0], { removeOtherwise: false })
		expect(order(keep)).toEqual(['a'])
	})
})
