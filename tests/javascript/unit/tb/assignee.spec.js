import { assigneesOf, completedRecipients, isAssignedTo, matchesAssigneeFilter, peopleOf, readAssignees, replacePerson, UNASSIGNED, writeAssignees } from '../../../../src/tb/assignee.js'
import { buildBoard, laneTaskDefaults } from '../../../../src/tb/board.js'
import { applyNewTaskDefaults, DEFAULT_PREFS } from '../../../../src/tb/progress.js'
import { groupTasks, sort } from '../../../../src/tb/sort.js'
import { breakdown, filterTasks, summary } from '../../../../src/tb/stats.js'
import { makeCalendar, makeTask } from './helpers.js'

import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'

const MAX = { uid: 'max', displayName: 'Max Muster', email: 'max@example.com' }
const ANNA = { uid: 'anna', displayName: 'Anna Beispiel', email: '' }

describe('assignee - stored as ATTENDEE', () => {
	it('reads an assignment written by another Tasks Board client', () => {
		const calendar = makeCalendar('work')
		const task = makeTask(calendar, { uid: 't1', attendee: 'ATTENDEE;CN=Max Muster;X-NC-USERID=max;X-TASKS-BOARD-ASSIGNED-BY=admin;SCHEDULE-AGENT=CLIENT:mailto:max@example.com' })
		expect(assigneesOf(task)).toEqual([{ uid: 'max', displayName: 'Max Muster', email: 'max@example.com', assignedBy: 'admin' }])
	})

	it('ignores attendees of other clients and keeps them', () => {
		const calendar = makeCalendar('work')
		const task = makeTask(calendar, { uid: 't2', attendee: 'ATTENDEE;CN=Extern:mailto:extern@example.com' })
		expect(assigneesOf(task)).toEqual([])
		writeAssignees(task.vtodo, [MAX], 'admin')
		const attendees = task.vtodo.getAllProperties('attendee')
		expect(attendees).toHaveLength(2)
		writeAssignees(task.vtodo, [], 'admin')
		expect(task.vtodo.getAllProperties('attendee').map(p => p.getFirstValue())).toEqual(['mailto:extern@example.com'])
	})

	it('writes one assignee with the parameters other clients understand', () => {
		const vtodo = new ICAL.Component('vtodo')
		writeAssignees(vtodo, [MAX], 'admin')
		writeAssignees(vtodo, [ANNA], 'admin')
		const attendees = vtodo.getAllProperties('attendee')
		expect(attendees).toHaveLength(1)
		const text = attendees[0].toICALString()
		expect(text).toContain('X-NC-USERID=anna')
		expect(text).toContain('SCHEDULE-AGENT=CLIENT')
		expect(text).toContain('X-TASKS-BOARD-ASSIGNED-BY=admin')
		expect(text).toContain('urn:x-nextcloud:user:anna')
		expect(readAssignees(vtodo)).toMatchObject([{ uid: 'anna', displayName: 'Anna Beispiel' }])
	})

	it('survives saving and loading', () => {
		const calendar = makeCalendar('work')
		const task = makeTask(calendar, { uid: 't3' })
		task._tbAssignees = writeAssignees(task.vtodo, [MAX], 'admin')
		const ics = ICAL.stringify(task.jCal)
		const again = makeTask(makeCalendar('x'), { uid: 'dummy' })
		again.vCalendar = new ICAL.Component(ICAL.parse(ics))
		again.initTodo()
		expect(assigneesOf(again)).toMatchObject([{ uid: 'max', email: 'max@example.com', assignedBy: 'admin' }])
	})

	it('filters and collects people', () => {
		const calendar = makeCalendar('work')
		const a = makeTask(calendar, { uid: 'a' })
		const b = makeTask(calendar, { uid: 'b' })
		a._tbAssignees = writeAssignees(a.vtodo, [MAX], 'admin')
		expect(matchesAssigneeFilter(a, { tags: [] })).toBe(true)
		expect(matchesAssigneeFilter(a, { tbAssignees: ['max'] })).toBe(true)
		expect(matchesAssigneeFilter(b, { tbAssignees: ['max'] })).toBe(false)
		expect(matchesAssigneeFilter(b, { tbAssignees: [UNASSIGNED] })).toBe(true)
		expect(b.matches('', { tags: [], tbAssignees: ['max'] })).toBe(false)
		expect(peopleOf([a, b])).toEqual([{ uid: 'max', displayName: 'Max Muster' }])
	})
})

describe('assignee - sorting, groups, board rows, subtasks', () => {
	const setup = () => {
		const calendar = makeCalendar('work')
		const t1 = makeTask(calendar, { uid: 't1', summary: 'Zeta', status: 'NEEDS-ACTION' })
		const t2 = makeTask(calendar, { uid: 't2', summary: 'Alpha', status: 'NEEDS-ACTION' })
		const t3 = makeTask(calendar, { uid: 't3', summary: 'Beta', status: 'NEEDS-ACTION' })
		t1._tbAssignees = writeAssignees(t1.vtodo, [ANNA], 'admin')
		t3._tbAssignees = writeAssignees(t3.vtodo, [MAX], 'admin')
		return { calendar, t1, t2, t3 }
	}

	it('sorts by person, unassigned last', () => {
		const { t1, t2, t3 } = setup()
		expect(sort([t2, t3, t1], 'assignee').map(t => t.summary)).toEqual(['Zeta', 'Beta', 'Alpha'])
	})

	it('groups by person', () => {
		const { t1, t2, t3 } = setup()
		const groups = groupTasks([t1, t2, t3], 'assignee')
		expect(groups.map(g => [g.type, g.value, g.tasks.length])).toEqual([['assignee', 'Anna Beispiel', 1], ['assignee', 'Max Muster', 1], ['assigneeNone', null, 1]])
	})

	it('shows board rows per person and new tasks in a row get that person', () => {
		const { calendar, t1, t2, t3 } = setup()
		const lanes = buildBoard([t1, t2, t3], { lanes: 'assignee', calendars: [calendar] })
		expect(lanes.map(l => l.type + ':' + (l.title || ''))).toEqual(['assignee:Anna Beispiel', 'assignee:Max Muster', 'assigneeNone:'])
		expect(laneTaskDefaults(lanes[1])).toEqual({ assignee: { uid: 'max', displayName: 'Max Muster', email: 'max@example.com' } })
		expect(laneTaskDefaults(lanes[2])).toEqual({})
	})

	it('new subtasks take over the person of the main task', () => {
		const { calendar, t3 } = setup()
		const sub = makeTask(calendar, { uid: 's1', related: 't3' })
		applyNewTaskDefaults(sub, t3, DEFAULT_PREFS)
		expect(assigneesOf(sub)).toMatchObject([{ uid: 'max', assignedBy: 'admin' }])
		const other = makeTask(calendar, { uid: 's2', related: 't3' })
		applyNewTaskDefaults(other, t3, { ...DEFAULT_PREFS, inheritFromParent: false })
		expect(assigneesOf(other)).toEqual([])
	})
})

describe('assignee - several persons', () => {
	const shared = (uid = 'both', people = [MAX, ANNA], by = 'max') => {
		const task = makeTask(makeCalendar('work'), { uid, summary: uid, status: 'NEEDS-ACTION' })
		task._tbAssignees = writeAssignees(task.vtodo, people, by)
		return task
	}

	it('stores one ATTENDEE per person and survives saving and loading', () => {
		const task = shared()
		expect(task.vtodo.getAllProperties('attendee')).toHaveLength(2)
		const again = makeTask(makeCalendar('x'), { uid: 'dummy' })
		again.vCalendar = new ICAL.Component(ICAL.parse(ICAL.stringify(task.jCal)))
		again.initTodo()
		expect(assigneesOf(again).map(person => person.uid)).toEqual(['max', 'anna'])
	})

	it('keeps who assigned a person when another one is added or removed', () => {
		const task = shared('t', [MAX], 'boss')
		expect(writeAssignees(task.vtodo, [MAX, ANNA], 'max').map(person => [person.uid, person.assignedBy])).toEqual([['max', 'boss'], ['anna', 'max']])
		expect(writeAssignees(task.vtodo, [ANNA], 'someone').map(person => [person.uid, person.assignedBy])).toEqual([['anna', 'max']])
	})

	it('leaves the answer of the others and attendees of other apps as they are', () => {
		const calendar = makeCalendar('work')
		const task = makeTask(calendar, { uid: 't', attendee: 'ATTENDEE;CN=Max Muster;PARTSTAT=ACCEPTED;X-NC-USERID=max;X-TASKS-BOARD-ASSIGNED-BY=boss;X-OTHER=1:mailto:max@example.com\r\nATTENDEE;CN=Extern:mailto:extern@example.com' })
		const lines = () => task.vtodo.getAllProperties('attendee').map(property => property.toICALString())
		const before = lines()
		expect(before).toHaveLength(2)
		writeAssignees(task.vtodo, [...assigneesOf(task), ANNA], 'max')
		expect(lines()).toHaveLength(3)
		expect(lines().slice(0, 2)).toEqual(before)
		writeAssignees(task.vtodo, [MAX], 'someone')
		expect(lines()).toEqual(before)
	})

	it('belongs to each of them, in filters and people lists', () => {
		const task = shared()
		expect(['max', 'anna', 'eve'].map(uid => isAssignedTo(task, uid))).toEqual([true, true, false])
		expect(matchesAssigneeFilter(task, { tbAssignees: ['anna'] })).toBe(true)
		expect(matchesAssigneeFilter(task, { tbAssignees: [UNASSIGNED] })).toBe(false)
		expect(peopleOf([task]).map(person => person.uid)).toEqual(['anna', 'max'])
	})

	it('names everyone who hears that the task is done, each once', () => {
		expect(completedRecipients(shared()).sort()).toEqual(['anna', 'max'])
		expect(completedRecipients(shared('t', [ANNA], 'max'))).toEqual(['max'])
	})

	it('shows up under each person in groups and board rows', () => {
		const tasks = [shared('a'), shared('b', [MAX]), shared('c', [])]
		const uids = list => list.map(task => task.uid)
		expect(groupTasks(tasks, 'assignee').map(group => [group.value, uids(group.tasks)])).toEqual([['Anna Beispiel', ['a']], ['Max Muster', ['a', 'b']], [null, ['c']]])
		const lanes = buildBoard(tasks, { lanes: 'assignee', calendars: [] })
		expect(lanes.map(lane => [lane.title, uids(lane.columns.open)])).toEqual([['Anna Beispiel', ['a']], ['Max Muster', ['a', 'b']], [undefined, ['c']]])
	})

	it('counts for each person in the dashboard, but once in the totals', () => {
		const tasks = [shared('a'), shared('b', [MAX])]
		expect(breakdown(tasks, 'person').map(group => [group.key, group.total])).toEqual([['user:max', 2], ['user:anna', 1]])
		expect(summary(tasks).remaining).toBe(2)
		expect(filterTasks(tasks, { people: ['anna'] })).toHaveLength(1)
	})

	it('replaces only the person a card is dragged from', () => {
		const eve = { uid: 'eve' }
		const uids = (...args) => replacePerson(...args).map(person => person.uid)
		expect(uids([MAX, ANNA], MAX, eve)).toEqual(['eve', 'anna'])
		expect(uids([MAX, ANNA], ANNA, eve)).toEqual(['max', 'eve'])
		// On a person who is there already, on nobody, from nobody
		expect(uids([MAX, ANNA], MAX, ANNA)).toEqual(['anna'])
		expect(uids([MAX, ANNA], MAX, null)).toEqual(['anna'])
		expect(uids([], null, eve)).toEqual(['eve'])
	})

	it('hands all persons on to new subtasks', () => {
		const sub = makeTask(makeCalendar('work'), { uid: 's', related: 'both' })
		applyNewTaskDefaults(sub, shared(), DEFAULT_PREFS)
		expect(assigneesOf(sub).map(person => [person.uid, person.assignedBy])).toEqual([['max', 'max'], ['anna', 'max']])
	})
})
