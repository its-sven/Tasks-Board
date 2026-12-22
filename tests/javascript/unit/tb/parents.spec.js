/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'

import { isParentInList } from '../../../../src/store/storeHelper.js'
import { groupByParent, parentFinder } from '../../../../src/tb/parents.js'

const tasks = [
	{ uid: 'a', related: null },
	{ uid: 'b', related: 'a' },
	{ uid: 'c', related: 'elsewhere' },
	{ uid: 'd', related: 'constructor' },
	{ uid: 'e', related: '__proto__' },
	{ uid: 'f', related: 'a' },
]
const keyed = Object.fromEntries(tasks.map(task => [task.uid, task]))

describe('parentFinder', () => {
	for (const [name, list] of [['a list keyed by UID', keyed], ['an array', tasks]]) {
		it(`finds parents in ${name}`, () => {
			expect(tasks.filter(parentFinder(list)).map(task => task.uid)).toEqual(['b', 'f'])
			expect(tasks.filter(task => isParentInList(task, list)).map(task => task.uid)).toEqual(['b', 'f'])
		})
	}

	it('finds a parent whose UID is "constructor"', () => {
		const parent = { uid: 'constructor' }
		expect(parentFinder({ constructor: parent })(tasks[3])).toBe(true)
		expect(parentFinder([parent])(tasks[3])).toBe(true)
	})
})

describe('groupByParent', () => {
	it('keeps the order and skips main tasks', () => {
		const groups = groupByParent(tasks)
		expect(groups.get('a').map(task => task.uid)).toEqual(['b', 'f'])
		expect(groups.get('constructor').map(task => task.uid)).toEqual(['d'])
		expect([...groups.keys()]).toEqual(['a', 'elsewhere', 'constructor', '__proto__'])
	})
})
