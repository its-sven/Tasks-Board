/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { taskUrlFromCalendar, taskUrlFromLink } from '../../../../src/tb/calendar.js'

import { describe, expect, it } from 'vitest'

describe('calendar - click on a task in the Calendar app', () => {
	it('builds the address of the task in Tasks Board', () => {
		expect(taskUrlFromCalendar({ calendarId: 'personal', taskId: 'abc-123.ics' })).toBe('/apps/tasks_board/calendars/personal/tasks/abc-123.ics')
		expect(taskUrlFromCalendar({ calendarId: 'work_shared_by_max', taskId: 'a b.ics' })).toBe('/apps/tasks_board/calendars/work_shared_by_max/tasks/a%20b.ics')
	})

	it('ignores incomplete events', () => {
		expect(taskUrlFromCalendar({ calendarId: 'personal' })).toBeNull()
		expect(taskUrlFromCalendar({})).toBeNull()
		expect(taskUrlFromCalendar()).toBeNull()
	})

	it('turns the link to the Tasks app into the address in Tasks Board', () => {
		expect(taskUrlFromLink('/apps/tasks/calendars/personal/tasks/abc-123.ics')).toBe('/apps/tasks_board/calendars/personal/tasks/abc-123.ics')
		expect(taskUrlFromLink('/nextcloud/index.php/apps/tasks/calendars/work/tasks/a%20b.ics')).toBe('/apps/tasks_board/calendars/work/tasks/a%20b.ics')
	})

	it('leaves other links alone', () => {
		expect(taskUrlFromLink('/apps/tasks_board/calendars/personal/tasks/abc.ics')).toBeNull()
		expect(taskUrlFromLink('/apps/calendar/dayGridMonth/now')).toBeNull()
		expect(taskUrlFromLink('/apps/tasks/calendars/personal/tasks/%E0%A4%A.ics')).toBeNull()
		expect(taskUrlFromLink(undefined)).toBeNull()
	})
})
