/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { checklistItems, daysFromToday, dependencyLines, durationDays, hoverPreviewOn, previewPosition, previewSubtasks, progressFromSubtasks, taskByKey } from '../../../../src/tb/hover.js'

import moment from '@nextcloud/moment'
import { describe, expect, it } from 'vitest'

import { link, makeCalendar, makeTask } from './helpers.js'

const VIEW = { width: 1000, height: 800 }

describe('hover preview', () => {
	it('goes below the symbol, above it when there is no room, always inside the window', () => {
		const card = { width: 300, height: 200 }
		expect(previewPosition({ left: 400, top: 100, bottom: 120, width: 20 }, card, VIEW)).toEqual({ left: 260, top: 126, placement: 'bottom' })
		expect(previewPosition({ left: 400, top: 700, bottom: 720, width: 20 }, card, VIEW)).toEqual({ left: 260, top: 494, placement: 'top' })
		// At the right edge
		expect(previewPosition({ left: 980, top: 100, bottom: 120, width: 20 }, card, VIEW).left).toBe(692)
		// Too high for both sides: the side with more room, inside the window
		const tall = previewPosition({ left: 10, top: 300, bottom: 320, width: 20 }, { width: 300, height: 700 }, VIEW)
		expect(tall.placement).toBe('bottom')
		expect(tall.top).toBe(92)
		expect(tall.left).toBe(8)
	})

	it('finds the task by its key, also with ~ in the uid', () => {
		const a = makeCalendar('list-a')
		const b = makeCalendar('list-b')
		const task = makeTask(b, { uid: 'one~two' })
		expect(taskByKey([a, b], task.key)).toBe(task)
		expect(taskByKey([a, b], 'missing~list-b')).toBeNull()
		expect(taskByKey([a, b], null)).toBeNull()
	})

	it('lists the checklist items with their text', () => {
		const note = 'Intro\n- [x] Order parts\n- [ ] Install\n```\n- [ ] not an item\n```\n1. [X] Test'
		expect(checklistItems(note)).toEqual([
			{ text: 'Order parts', checked: true },
			{ text: 'Install', checked: false },
			{ text: 'Test', checked: true },
		])
		expect(checklistItems('')).toEqual([])
	})

	it('shows open subtasks first, then by due date', () => {
		const calendar = makeCalendar('c')
		const parent = makeTask(calendar, { uid: 'p' })
		const done = makeTask(calendar, { uid: 'done', status: 'COMPLETED', completed: moment(), related: 'p' })
		const later = makeTask(calendar, { uid: 'later', due: moment().add(5, 'days'), related: 'p' })
		const sooner = makeTask(calendar, { uid: 'sooner', due: moment().add(1, 'days'), related: 'p' })
		const none = makeTask(calendar, { uid: 'none', related: 'p' })
		;[done, later, sooner, none].forEach(sub => link(parent, sub))
		expect(previewSubtasks(parent).map(sub => sub.uid)).toEqual(['sooner', 'later', 'none', 'done'])
		expect(progressFromSubtasks(parent, { autoProgress: true })).toBe(true)
		expect(progressFromSubtasks(parent, { autoProgress: false })).toBe(false)
		expect(progressFromSubtasks(none, { autoProgress: true })).toBe(false)
	})

	it('counts days from today and the duration', () => {
		const now = moment('2026-12-07T15:00:00')
		expect(daysFromToday(moment('2026-12-10T08:00:00'), now)).toBe(3)
		expect(daysFromToday(moment('2026-12-07T23:00:00'), now)).toBe(0)
		expect(daysFromToday(moment('2026-12-05'), now)).toBe(-2)
		expect(daysFromToday(null, now)).toBeNull()
		const calendar = makeCalendar('d')
		expect(durationDays(makeTask(calendar, { uid: 'span', start: moment('2026-12-07'), due: moment('2026-12-11') }))).toBe(5)
		expect(durationDays(makeTask(calendar, { uid: 'due-only', due: moment('2026-12-11') }))).toBeNull()
	})

	it('lists the dependencies before and after, with conflicts and links of other apps', () => {
		const calendar = makeCalendar('e')
		const pred = makeTask(calendar, { uid: 'pred', start: moment().add(1, 'days'), due: moment().add(5, 'days') })
		const task = makeTask(calendar, { uid: 'task', start: moment().add(2, 'days'), due: moment().add(6, 'days') })
		const needed = makeTask(calendar, { uid: 'needed' })
		const getters = {
			tbPredecessors: t => (t === task ? [{ task: pred, type: 'FINISHTOSTART', gap: null }] : []),
			tbSuccessors: () => [],
			tbNeeds: t => (t === task ? [needed] : []),
			tbNeededBy: () => [],
		}
		const { before, after } = dependencyLines(task, getters)
		expect(before.map(line => [line.task.uid, line.conflict, line.external])).toEqual([['pred', true, false], ['needed', false, true]])
		expect(after).toEqual([])
	})

	it('is on unless switched off', () => {
		expect(hoverPreviewOn({})).toBe(true)
		expect(hoverPreviewOn(undefined)).toBe(true)
		expect(hoverPreviewOn({ hoverPreview: false })).toBe(false)
	})
})
