/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it, vi } from 'vitest'
import { openTask, sidebarSection, taskRoute } from '../../../../src/tb/route.js'

const task = { uri: 'a.ics', uid: 'a', key: 'work/a', calendar: { id: 'work' } }

describe('route - open a task', () => {
	it('opens the task in the list or collection shown', () => {
		expect(taskRoute({ params: { calendarId: 'work' } }, task)).toEqual({ name: 'calendarsTask', params: { calendarId: 'work', taskId: 'a.ics' } })
		expect(taskRoute({ params: { collectionId: 'today' } }, task)).toEqual({ name: 'collectionsTask', params: { collectionId: 'today', taskId: 'a.ics' } })
		expect(taskRoute({ params: {} }, task, 'all')).toEqual({ name: 'collectionsTask', params: { collectionId: 'all', taskId: 'a.ics' } })
		expect(taskRoute({ params: {} }, task)).toBeNull()
	})

	it('loads the completed subtasks once and does nothing for the open task', async () => {
		const dispatch = vi.fn(() => Promise.resolve())
		const push = vi.fn(() => Promise.resolve())
		const vm = { $route: { params: { calendarId: 'work' } }, $router: { push }, $store: { dispatch } }
		await openTask(vm, task)
		expect(dispatch).toHaveBeenCalledWith('getTasksFromCalendar', { calendar: task.calendar, completed: true, related: 'a' })
		expect(push).toHaveBeenCalledWith({ name: 'calendarsTask', params: { calendarId: 'work', taskId: 'a.ics' } })

		vm.$route.params.taskId = 'a.ics'
		await openTask(vm, task)
		expect(push).toHaveBeenCalledTimes(1)

		const loaded = { ...task, uri: 'b.ics', calendar: { id: 'work', loadedCompleted: true } }
		await openTask(vm, loaded)
		expect(dispatch).toHaveBeenCalledTimes(1)
	})
})

describe('route - jump to a section of the sidebar', () => {
	it('waits until the fields above the section are there', async () => {
		document.body.innerHTML = '<div class="tb-sidebar-fields"></div><section id="tb-sidebar-comments"></section>'
		let found = null
		const waiting = sidebarSection('tb-sidebar-comments').then(section => { found = section })
		await new Promise(resolve => setTimeout(resolve, 150))
		expect(found).toBeNull()
		document.querySelector('.tb-sidebar-fields').innerHTML = '<div></div>'
		await waiting
		expect(found.id).toBe('tb-sidebar-comments')
		document.body.innerHTML = ''
	})
})
