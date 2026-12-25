/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import TbTimeline from '../../../../src/tb/components/TbTimeline.vue'
import { SHORTCUTS } from '../../../../src/tb/shortcuts.js'
import { clampDays, KEY_DELAY, timelineKey } from '../../../../src/tb/timelineKeys.js'

import moment from '@nextcloud/moment'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createStore } from 'vuex'

import { link, makeCalendar, makeTask } from './helpers.js'

vi.mock('../../../../src/tb/closed.js', async original => ({ ...await original(), loadCompletedSubtasks: () => Promise.resolve() }))

const key = (name, mods = {}) => ({ key: name, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods })

describe('timelineKey', () => {
	it('maps the keys of a row', () => {
		expect(timelineKey(key('ArrowDown'))).toEqual({ type: 'focus', to: 'next' })
		expect(timelineKey(key('k'))).toEqual({ type: 'focus', to: 'previous' })
		expect(timelineKey(key('Home'))).toEqual({ type: 'focus', to: 'first' })
		expect(timelineKey(key('ArrowRight'))).toEqual({ type: 'expand', expanded: true })
		expect(timelineKey(key('Enter'))).toEqual({ type: 'open' })
		expect(timelineKey(key('Escape'))).toEqual({ type: 'cancel' })
		expect(timelineKey(key('ArrowLeft', { shiftKey: true }))).toEqual({ type: 'shift', edge: 'move', days: -1 })
		expect(timelineKey(key('s'))).toEqual({ type: 'shift', edge: 'start', days: 1 })
		expect(timelineKey(key('S', { shiftKey: true }))).toEqual({ type: 'shift', edge: 'start', days: -1 })
		expect(timelineKey(key('e'))).toEqual({ type: 'shift', edge: 'end', days: 1 })
		expect(timelineKey(key('E', { shiftKey: true }))).toEqual({ type: 'shift', edge: 'end', days: -1 })
	})

	it('leaves the keys of the browser and the system alone', () => {
		for (const mods of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
			for (const name of ['ArrowLeft', 'ArrowDown', 's', 'e', 'Enter']) {
				expect(timelineKey(key(name, mods))).toBeNull()
			}
		}
		expect(timelineKey(key('ArrowDown', { shiftKey: true }))).toBeNull()
		expect(timelineKey(key('Tab'))).toBeNull()
	})

	it('keeps at least one day between start and end', () => {
		const span = { start: moment('2026-12-01'), end: moment('2026-12-03') }
		expect(clampDays(span, 'start', 5)).toBe(2)
		expect(clampDays(span, 'end', -5)).toBe(-2)
		expect(clampDays(span, 'move', -5)).toBe(-5)
	})

	it('is explained in the shortcut overview', () => {
		const keys = SHORTCUTS.flatMap(entry => entry.keys)
		expect(keys).toEqual(expect.arrayContaining(['Shift+←', 'Shift+→', 'S', 'Shift+S', 'E', 'Shift+E']))
	})
})

describe('timeline keyboard', () => {
	let wrapper
	let dispatched

	const day = offset => moment().startOf('day').add(offset, 'days')

	const setup = ({ readOnly = false, fails = false } = {}) => {
		dispatched = []
		const calendar = makeCalendar('keys', { readOnly })
		const project = makeTask(calendar, { uid: 'project', summary: 'Project', start: day(0), due: day(4) })
		link(project, makeTask(calendar, { uid: 'sub', summary: 'Sub', start: day(1), due: day(2), related: 'project' }))
		makeTask(calendar, { uid: 'series', summary: 'Series', start: day(5), due: day(6), lines: ['RRULE:FREQ=DAILY'] })
		const collapsed = []
		const store = createStore({
			state: { collapsed },
			getters: {
				tbView: () => () => ({}),
				tbShowClosed: () => false,
				searchQuery: () => '',
				filter: () => ({}),
				sortOrder: () => 'default',
				sortDirection: () => false,
				isTbTimelineCollapsed: state => id => state.collapsed.includes(id),
				tbSuccessors: () => () => [],
				tbNeededBy: () => () => [],
			},
			mutations: {
				setTbTimelineCollapsed: (state, { keys }) => keys.forEach(id => state.collapsed.includes(id)
					? state.collapsed.splice(state.collapsed.indexOf(id), 1)
					: state.collapsed.push(id)),
			},
			actions: {
				tbShiftDates: (context, payload) => {
					dispatched.push(payload)
					if (payload.edge === 'end') {
						payload.task._dueMoment = payload.task.dueMoment.clone().add(payload.days, 'days')
					}
					if (fails) {
						// As updateTask does: no exception, the task is marked
						payload.task.syncStatus = { status: 'error' }
					}
					return { changed: 1, pushed: 0 }
				},
			},
		})
		const push = vi.fn(() => Promise.resolve())
		wrapper = mount(TbTimeline, {
			props: { calendars: [reactive(calendar)], viewKey: 'x' },
			attachTo: document.body,
			global: { plugins: [store], mocks: { $route: { params: { calendarId: 'keys' }, name: 'calendars' }, $router: { push } } },
		})
		return { push }
	}

	const rows = () => [...wrapper.element.querySelectorAll('[data-tb-row]')]
	const focused = () => document.activeElement
	const press = async (name, mods = {}) => {
		focused().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...mods }))
		await flushPromises()
	}
	const start = async name => {
		rows().find(row => row.getAttribute('aria-label').startsWith(name)).focus()
		await flushPromises()
	}
	const status = () => wrapper.element.querySelector('[role="status"]').textContent
	const width = () => focused().querySelector('.tb-timeline__bar').style.width

	beforeEach(() => vi.useFakeTimers())
	afterEach(() => {
		wrapper.unmount()
		document.body.innerHTML = ''
		vi.useRealTimers()
	})

	it('has one tab stop and walks the rows with the arrow keys', async () => {
		setup()
		expect(rows()).toHaveLength(3)
		expect(rows().filter(row => row.tabIndex === 0)).toHaveLength(1)
		expect([...wrapper.element.querySelectorAll('.tb-timeline__row button')].every(button => button.tabIndex === -1)).toBe(true)
		rows()[0].focus()
		await press('ArrowDown')
		expect(focused()).toBe(rows()[1])
		expect(rows().map(row => row.tabIndex)).toEqual([-1, 0, -1])
		await press('End')
		expect(focused()).toBe(rows()[2])
		await press('Home')
		await press('ArrowLeft')
		expect(rows()).toHaveLength(2)
		expect(focused()).toBe(rows()[0])
	})

	it('names the task and its days', async () => {
		setup()
		const label = rows()[0].getAttribute('aria-label')
		expect(label).toContain('Project')
		expect(label).toContain(day(0).format('L'))
		expect(label).toContain(day(4).format('L'))
	})

	it('opens the task with Enter', async () => {
		const { push } = setup()
		await start('Project')
		await press('Enter')
		expect(push).toHaveBeenCalledTimes(1)
	})

	it('sends several steps as one change, with the rules of dragging', async () => {
		setup()
		await start('Project')
		const before = width()
		await press('ArrowRight', { shiftKey: true })
		await press('ArrowRight', { shiftKey: true })
		expect(status()).toContain(day(2).format('L'))
		expect(width()).toBe(before)
		await vi.advanceTimersByTimeAsync(KEY_DELAY - 1)
		expect(dispatched).toEqual([])
		await vi.advanceTimersByTimeAsync(1)
		expect(dispatched).toHaveLength(1)
		expect(dispatched[0]).toMatchObject({ days: 2, edge: 'move', withSubtasks: true, pushSuccessors: true })
		expect(dispatched[0].task.uid).toBe('project')
	})

	it('changes the start and the end', async () => {
		setup()
		await start('Project')
		await press('e')
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		await press('s')
		// The other edge sends what is waiting first
		await press('E', { shiftKey: true })
		expect(dispatched.map(({ edge, days, withSubtasks }) => [edge, days, withSubtasks])).toEqual([['end', 1, false], ['start', 1, false]])
	})

	it('announces the days including a change that was just sent', async () => {
		setup()
		await start('Project')
		await press('e')
		await press('s')
		expect(status()).toContain(day(1).format('L') + ' – ' + day(5).format('L'))
	})

	it('sends what is waiting when the focus goes to another row or the view closes', async () => {
		setup()
		await start('Project')
		await press('ArrowRight', { shiftKey: true })
		await press('ArrowDown')
		expect(dispatched).toHaveLength(1)
		await press('ArrowRight', { shiftKey: true })
		wrapper.unmount()
		expect(dispatched).toHaveLength(2)
	})

	it('takes the change back with Escape while it is not saved', async () => {
		setup()
		await start('Project')
		await press('ArrowRight', { shiftKey: true })
		await press('Escape')
		await vi.advanceTimersByTimeAsync(KEY_DELAY * 2)
		expect(dispatched).toEqual([])
		expect(status()).not.toBe('')
	})

	it('sends nothing when the steps cancel each other out', async () => {
		setup()
		await start('Project')
		await press('ArrowRight', { shiftKey: true })
		await press('ArrowLeft', { shiftKey: true })
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		expect(dispatched).toEqual([])
	})

	it('announces saving, or that it failed', async () => {
		setup()
		await start('Project')
		await press('ArrowRight', { shiftKey: true })
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		expect(status()).toContain('Saved')
		wrapper.unmount()
		setup({ fails: true })
		await start('Project')
		await press('ArrowRight', { shiftKey: true })
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		expect(status()).toContain('could not be changed')
	})

	it('does not change series or tasks of read-only lists, and says so', async () => {
		setup()
		await start('Series')
		await press('ArrowRight', { shiftKey: true })
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		expect(dispatched).toEqual([])
		expect(status()).toContain('cannot be changed')
		wrapper.unmount()
		setup({ readOnly: true })
		await start('Project')
		await press('e')
		await vi.advanceTimersByTimeAsync(KEY_DELAY)
		expect(dispatched).toEqual([])
	})
})
