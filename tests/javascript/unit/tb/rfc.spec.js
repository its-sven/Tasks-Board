/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { partstatFor, readAssignees, syncAssigneePartstat, writeAssignees } from '../../../../src/tb/assignee.js'
import { linkIndex, readDependsOn, readLinks, writeDependsOn } from '../../../../src/tb/dependencies.js'
import { applyProgress } from '../../../../src/tb/progress.js'
import { isFailed, isNotStarted } from '../../../../src/tb/status.js'
import { boardColumn } from '../../../../src/tb/waiting.js'
import { makeCalendar, makeTask } from './helpers.js'

import moment from '@nextcloud/moment'

import { describe, expect, it } from 'vitest'

const unfold = text => text.replace(/\r\n /g, '')

describe('RFC 10051 - status PENDING and FAILED', () => {
	const calendar = makeCalendar('rfc-status')

	it('treats PENDING like a task that is not started', () => {
		const task = makeTask(calendar, { uid: 'pending', status: 'PENDING' })
		expect(isNotStarted(task.status)).toBe(true)
		expect(isNotStarted(null)).toBe(true)
		expect(isNotStarted('IN-PROCESS')).toBe(false)
		expect(boardColumn(task, moment())).toBe('open')
		// Progress from subtasks starts it like NEEDS-ACTION
		expect(applyProgress(task, 40)).toBe(true)
		expect(task.status).toBe('IN-PROCESS')
	})

	it('shows FAILED in "Open" and does not overwrite it with the progress of subtasks', () => {
		const task = makeTask(calendar, { uid: 'failed', status: 'FAILED', percent: 30 })
		expect(isFailed(task)).toBe(true)
		expect(boardColumn(task, moment())).toBe('open')
		applyProgress(task, 60)
		expect(task.status).toBe('FAILED')
		expect(isFailed(makeTask(calendar, { uid: 'open' }))).toBe(false)
	})
})

describe('RFC 9253 - DEPENDS-ON', () => {
	it('reads the tasks a task depends on, apart from the dependencies with dates', () => {
		const calendar = makeCalendar('rfc-depends')
		const needed = makeTask(calendar, { uid: 'needed' })
		const task = makeTask(calendar, {
			uid: 'needs',
			lines: [
				'RELATED-TO;RELTYPE=DEPENDS-ON:needed',
				'RELATED-TO;RELTYPE=depends-on:needed',
				'RELATED-TO;RELTYPE=DEPENDS-ON:elsewhere',
				'RELATED-TO;RELTYPE=FINISHTOSTART:needed',
			],
		})
		expect(task._tbDependsOn).toEqual(['needed', 'elsewhere'])
		expect(readLinks(task.vtodo)).toEqual([{ type: 'FINISHTOSTART', uid: 'needed', gap: null }])

		const index = linkIndex([needed, task])
		expect(index.needs.get(task.key)).toEqual([needed])
		expect(index.neededBy.get(needed.key)).toEqual([task])
		// Not a dependency with dates: nothing moves along it
		expect(index.successors.get(needed.key)).toBeUndefined()
	})

	it('writes them again for template copies and keeps the other links', () => {
		const calendar = makeCalendar('rfc-depends-write')
		const task = makeTask(calendar, { uid: 'copy', lines: ['RELATED-TO;RELTYPE=DEPENDS-ON:old', 'RELATED-TO;RELTYPE=STARTTOSTART:next'] })
		writeDependsOn(task.vtodo, ['new'])
		expect(readDependsOn(task.vtodo)).toEqual(['new'])
		expect(readLinks(task.vtodo)).toEqual([{ type: 'STARTTOSTART', uid: 'next', gap: null }])
	})
})

describe('RFC 5545 - PARTSTAT of the assigned person', () => {
	const anna = { uid: 'anna', displayName: 'Anna', email: 'anna@example.com' }

	it('follows the status of the task', () => {
		expect(partstatFor('IN-PROCESS')).toBe('IN-PROCESS')
		expect(partstatFor('COMPLETED')).toBe('COMPLETED')
		expect(partstatFor('FAILED')).toBe('FAILED')
		expect(partstatFor('NEEDS-ACTION')).toBe('NEEDS-ACTION')
		expect(partstatFor(null)).toBe('NEEDS-ACTION')
		expect(partstatFor('CANCELLED')).toBeNull()

		const calendar = makeCalendar('rfc-partstat')
		const task = makeTask(calendar, { uid: 'assigned', status: 'IN-PROCESS' })
		writeAssignees(task.vtodo, [anna], 'boss')
		expect(unfold(task.vtodo.toString())).toContain('PARTSTAT=IN-PROCESS')

		task.complete = 100
		expect(unfold(task.vtodo.toString())).toContain('PARTSTAT=COMPLETED')
		task.complete = 0
		expect(unfold(task.vtodo.toString())).toContain('PARTSTAT=NEEDS-ACTION')
		task.status = 'CANCELLED'
		expect(unfold(task.vtodo.toString())).toContain('PARTSTAT=NEEDS-ACTION')
		expect(readAssignees(task.vtodo)[0].uid).toBe('anna')
	})

	it('keeps an answer from another app while the task is not started', () => {
		const calendar = makeCalendar('rfc-partstat-answer')
		const task = makeTask(calendar, {
			uid: 'answered',
			attendee: 'ATTENDEE;CN=Anna;PARTSTAT=ACCEPTED;X-NC-USERID=anna:mailto:anna@example.com',
			lines: ['ATTENDEE;CN=Guest;PARTSTAT=TENTATIVE:mailto:guest@example.com'],
		})
		expect(syncAssigneePartstat(task.vtodo)).toBe(false)
		task.status = 'IN-PROCESS'
		const text = unfold(task.vtodo.toString())
		expect(text).toContain('PARTSTAT=IN-PROCESS;X-NC-USERID=anna')
		// Attendees without a Nextcloud user stay as they are
		expect(text).toContain('PARTSTAT=TENTATIVE')
	})
})
