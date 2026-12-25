/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Pure helpers for the Kanban board (no store, no DOM), so they can be unit tested.
 */

import { isTaskInList, searchSubTasks, sort } from '../store/storeHelper.js'
import { assigneesOf, isAssignedTo } from './assignee.js'
import { isListHidden } from './hidden.js'
import { PRIORITY_GROUPS, PRIORITY_VALUES, priorityGroup } from './priority.js'
import { isTemplateCalendar } from './templates.js'

import { getCurrentUser } from '@nextcloud/auth'

import moment from '@nextcloud/moment'

import { boardColumn, followUpDate } from './waiting.js'

/** Columns in display order */
export const COLUMNS = ['open', 'inProgress', 'waiting', 'done', 'cancelled']

/** Collections that can be shown as a board */
const BOARD_COLLECTIONS = ['all', 'current', 'starred', 'today', 'assigned']

/** Collections with the button for completed tasks: those with a board, and "Week" (a list only) */
export const CLOSED_COLLECTIONS = [...BOARD_COLLECTIONS, 'week']

/** In collections, the done/cancelled columns only show tasks closed within this many days */
export const RECENTLY_CLOSED_DAYS = 14

/** Number of done/cancelled cards shown before "show more" */
export const CLOSED_LIMIT = 20

const DEFAULT_VIEW = Object.freeze({
	mode: 'list',
	cards: 'root',
	lanes: 'none',
	// Order of the cards: 'sort' (like the sort order) or 'manual' (dragged by hand)
	boardOrder: 'sort',
})

/**
 * Returns the moment a task was closed (completed or cancelled)
 *
 * @param {object} task The task
 * @return {moment} The moment (may be invalid)
 */
function closedMoment(task) {
	if (task.completed && task.completedDateMoment.isValid()) {
		return task.completedDateMoment
	}
	return task.modifiedMoment
}

/**
 * Whether a closed task belongs to a collection board
 *
 * @param {object} task The task
 * @param {string} collectionId The collection
 * @param {moment} now The current time
 * @param {string} me User id of the current user
 * @return {boolean}
 */
export function closedTaskInCollection(task, collectionId, now, me) {
	// Like the open tasks: the template list and hidden lists stay out of the collections
	if (isTemplateCalendar(task.calendar) || isListHidden(task.calendar)) {
		return false
	}
	const closed = closedMoment(task)
	if (!closed.isValid() || now.diff(closed, 'days', true) > RECENTLY_CLOSED_DAYS) {
		return false
	}
	if (collectionId === 'starred') {
		return task.priority > 0 && task.priority < 5
	}
	if (collectionId === 'assigned') {
		return isAssignedTo(task, me)
	}
	return true
}

/**
 * The closed main tasks of a list that belong to a collection (closed recently)
 *
 * @param {object} calendar The list
 * @param {string} collectionId The collection
 * @param {object} options Options
 * @param {moment} options.now The current time
 * @param {string} options.me User id of the current user
 * @return {Array} The tasks
 */
export function closedTasksOfCollection(calendar, collectionId, { now = moment(), me = getCurrentUser()?.uid } = {}) {
	return Object.values(calendar.tasks).filter(task => task.closed
		&& closedTaskInCollection(task, collectionId, now, me)
		&& !parentTask(task))
}

/**
 * Collects the tasks to show as cards
 *
 * @param {object} options Options
 * @param {Array} options.calendars The calendars to show
 * @param {string|null} options.collectionId The collection, or null for a single list
 * @param {string} options.cards 'root' (main tasks) or 'all' (incl. subtasks)
 * @param {string} options.searchQuery The current search query
 * @param {object} options.filter The current filter ({ tags: [], tbAssignees: [] })
 * @param {moment} options.now The current time
 * @param {string} options.me User id of the current user
 * @return {Array} The tasks
 */
export function collectBoardTasks({ calendars, collectionId = null, cards = 'root', searchQuery = '', filter = { tags: [] }, now = moment(), me = getCurrentUser()?.uid }) {
	const rootOnly = cards !== 'all'
	const filtering = isFiltering(searchQuery, filter)
	const result = []
	for (const calendar of calendars) {
		for (const task of Object.values(calendar.tasks)) {
			if (collectionId) {
				const inCollection = task.closed
					? closedTaskInCollection(task, collectionId, now, me)
					: isTaskInList(task, collectionId, rootOnly)
				if (!inCollection) {
					continue
				}
			}
			if (rootOnly && parentTask(task)) {
				continue
			}
			if (filtering && !task.matches(searchQuery, filter) && !(rootOnly && searchSubTasks(task, searchQuery, filter))) {
				continue
			}
			result.push(task)
		}
	}
	return result
}

/**
 * Whether a search or a filter is active
 *
 * @param {string} searchQuery The search
 * @param {object} filter The filter (tags, persons)
 * @return {boolean}
 */
export function isFiltering(searchQuery, filter) {
	return !!searchQuery || (filter?.tags?.length > 0) || (filter?.tbAssignees?.length > 0)
}

/**
 * Returns the parent task (in the same list) or null.
 * The tasks of a list are keyed by UID, so this is a lookup, not a search.
 *
 * @param {object} task The task
 * @return {object|null} The parent
 */
export function parentTask(task) {
	const tasks = task.related ? task.calendar?.tasks : null
	const parent = tasks && Object.hasOwn(tasks, task.related) ? tasks[task.related] : null
	return parent?.uid === task.related ? parent : null
}

/**
 * Sorts the cards of one column
 *
 * @param {string} column The column
 * @param {Array} tasks The tasks
 * @param {string} sortOrder The user's sort order
 * @param {boolean} sortDirection The user's sort direction
 * @param {Function} sortFn The sort function for open columns
 * @return {Array} The sorted tasks
 */
function sortColumn(column, tasks, sortOrder = 'default', sortDirection = false, sortFn = sort) {
	if (column === 'done' || column === 'cancelled') {
		return [...tasks].sort((a, b) => closedMoment(b).valueOf() - closedMoment(a).valueOf())
	}
	if (column === 'waiting' && sortOrder !== 'manual') {
		// Earliest follow-up first, tasks without date last
		const time = task => followUpDate(task)?.valueOf() ?? Infinity
		return [...tasks].sort((a, b) => {
			const aTime = time(a)
			const bTime = time(b)
			if (aTime !== bTime) {
				return aTime - bTime
			}
			return a.summary.localeCompare(b.summary)
		})
	}
	return sortFn([...tasks], sortOrder, sortDirection)
}

/**
 * Groups tasks into lanes and columns
 *
 * @param {Array} tasks The tasks
 * @param {object} options Options
 * @param {string} options.lanes 'none', 'calendar', 'parent', 'priority' or 'assignee'
 * @param {boolean} options.showCancelled Whether to show the cancelled column
 * @param {Array} options.calendars The calendars (for lane order)
 * @param {string} options.sortOrder The user's sort order
 * @param {boolean} options.sortDirection The user's sort direction
 * @param {Function} options.sortFn The sort function for open columns
 * @param {moment} options.now The current time
 * @return {Array} Lanes: { key, type, title?, color?, calendarId?, parentUid?, group?, columns: { [column]: tasks[] } }
 */
export function buildBoard(tasks, { lanes = 'none', showCancelled = false, calendars = [], sortOrder = 'default', sortDirection = false, sortFn = sort, now = moment() } = {}) {
	const columns = COLUMNS.filter(column => showCancelled || column !== 'cancelled')
	const laneMap = new Map()
	const getLane = (key, data) => {
		if (!laneMap.has(key)) {
			laneMap.set(key, { key, ...data, columns: Object.fromEntries(columns.map(column => [column, []])) })
		}
		return laneMap.get(key)
	}

	for (const task of tasks) {
		const column = boardColumn(task, now)
		if (!columns.includes(column)) {
			continue
		}
		let lane
		let more = []
		switch (lanes) {
		case 'calendar':
			lane = getLane('calendar-' + task.calendar.id, { type: 'calendar', title: task.calendar.displayName, color: task.calendar.color, calendarId: task.calendar.id })
			break
		case 'parent': {
			const parent = parentTask(task)
			lane = parent
				? getLane('parent-' + parent.uid, { type: 'parent', title: parent.summary, color: task.calendar.color, parentUid: parent.uid, calendarId: parent.calendar.id })
				: getLane('parent-none', { type: 'parentNone' })
			break
		}
		case 'priority': {
			const group = priorityGroup(task)
			lane = getLane('priority-' + group, { type: 'priority', group })
			break
		}
		case 'assignee': {
			// A task with several persons shows up in the row of each of them
			[lane, ...more] = assigneesOf(task).map(({ uid, displayName, email }) => getLane('assignee-' + uid, { type: 'assignee', title: displayName, assignee: { uid, displayName, email } }))
			lane ??= getLane('assignee-none', { type: 'assigneeNone' })
			break
		}
		default:
			lane = getLane('all', { type: 'all' })
		}
		for (const target of [lane, ...more]) {
			target.columns[column].push(task)
		}
	}

	let result = [...laneMap.values()]
	if (lanes === 'calendar') {
		const order = calendars.map(calendar => 'calendar-' + calendar.id)
		result.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
	} else if (lanes === 'priority') {
		result.sort((a, b) => PRIORITY_GROUPS.indexOf(a.group) - PRIORITY_GROUPS.indexOf(b.group))
	} else if (lanes === 'assignee') {
		result.sort((a, b) => {
			if (a.type !== b.type) {
				return a.type === 'assigneeNone' ? 1 : -1
			}
			return (a.title || '').localeCompare(b.title || '')
		})
	} else if (lanes === 'parent') {
		result.sort((a, b) => {
			if (a.type !== b.type) {
				return a.type === 'parentNone' ? 1 : -1
			}
			return (a.title || '').localeCompare(b.title || '')
		})
	}
	if (result.length === 0) {
		result = [getLane('all', { type: 'all' })]
	}
	for (const lane of result) {
		for (const column of columns) {
			lane.columns[column] = sortColumn(column, lane.columns[column], sortOrder, sortDirection, sortFn)
		}
	}
	return result
}

/**
 * Rows actually used: rows by main task only make sense if subtasks are shown as cards
 *
 * @param {object} view The view settings
 * @return {string} 'none', 'calendar', 'parent' or 'priority'
 */
export function effectiveLanes(view) {
	return view.lanes === 'parent' && view.cards !== 'all' ? 'none' : view.lanes
}

/** Columns whose cards can be put in order by hand (done/cancelled stay sorted by date) */
export const MANUAL_COLUMNS = ['open', 'inProgress', 'waiting']

/**
 * New sort orders after a card was put at a position by hand.
 * Like the manual order of the list: the moved task gets a value between its
 * neighbours, the following tasks are only changed if necessary.
 *
 * @param {Array} tasks Tasks of the column in their current order (with or without the moved task)
 * @param {object} task The moved task
 * @param {number} newIndex Its new position
 * @return {Array<{task: object, order: number}>} Changed sort orders
 */
export function manualOrderChanges(tasks, task, newIndex) {
	const list = tasks.filter(other => other !== task)
	const index = Math.max(0, Math.min(list.length, newIndex))
	list.splice(index, 0, task)
	const prev = list[index - 1]
	const next = list[index + 1]
	let order
	if (next && (!prev || next.sortOrder - 1 > prev.sortOrder)) {
		order = next.sortOrder - 1
	} else if (prev) {
		order = prev.sortOrder + 1
	} else {
		order = task.sortOrder
	}
	const orders = list.map(other => other === task ? Math.max(0, order) : other.sortOrder)
	for (let i = 1; i < orders.length; i++) {
		if (orders[i] <= orders[i - 1]) {
			orders[i] = orders[i - 1] + 1
		}
	}
	return list
		.map((other, i) => ({ task: other, order: orders[i] }))
		.filter(change => change.task.sortOrder !== change.order)
}

/**
 * Properties of a task added in a collection, so it shows up there
 * (header input, board): starred → important, today/week → due today,
 * current → started now, assigned → me, waiting → follow-up in a week,
 * follow-up → follow-up today
 *
 * @param {string|null} collectionId The collection
 * @param {object} options Options
 * @param {boolean} options.allDay Whether new dates are all-day (setting)
 * @param {object|null} options.me The current user as assignee (see currentPerson)
 * @param {moment} options.now The current time
 * @return {object} Properties for the createTask action
 */
export function collectionTaskProperties(collectionId, { allDay = false, me = null, now = moment() } = {}) {
	switch (collectionId) {
	case 'starred':
		return { priority: 1 }
	case 'today':
	case 'week':
		return { due: now.clone().startOf('day').format('YYYY-MM-DDTHH:mm:ss'), allDay }
	case 'current':
		return { start: now.format('YYYY-MM-DDTHH:mm:ss') }
	case 'assigned':
		return { tbAssignees: me ? [me] : [] }
	case 'waiting':
		return { tbWaitDays: 7 }
	case 'followup':
		return { tbWaitDays: 0 }
	default:
		return {}
	}
}

/** Columns in which new tasks can be added directly */
export const ADD_COLUMNS = ['open', 'inProgress', 'waiting']

/**
 * Properties of a task added directly in a board row
 *
 * @param {object} lane The row (see buildBoard)
 * @return {{calendarId: (string|undefined), priority: (number|undefined), related: (string|undefined), assignee: (object|undefined)}}
 */
export function laneTaskDefaults(lane) {
	const defaults = {}
	if (lane.type === 'assignee' && lane.assignee) {
		defaults.assignee = lane.assignee
	}
	if (lane.calendarId) {
		defaults.calendarId = lane.calendarId
	}
	if (lane.type === 'parent' && lane.parentUid) {
		defaults.related = lane.parentUid
	}
	// Tasks added in a priority row get its value (none: no priority)
	if (lane.type === 'priority' && PRIORITY_VALUES[lane.group]) {
		defaults.priority = PRIORITY_VALUES[lane.group]
	}
	return defaults
}

/**
 * Key under which the view settings of a route are stored
 *
 * @param {object} route The route
 * @return {string|null} The key or null if the route cannot be shown as a board
 */
export function viewKeyForRoute(route) {
	if (route.params.calendarId) {
		return 'calendar:' + route.params.calendarId
	}
	if (route.params.collectionId && BOARD_COLLECTIONS.includes(route.params.collectionId)) {
		return 'collection:' + route.params.collectionId
	}
	return null
}

/**
 * Parses the stored view settings
 *
 * @param {string|object} value The stored JSON (or already parsed object)
 * @return {object} The view settings by key
 */
export function parseViews(value) {
	if (value && typeof value === 'object') {
		return value
	}
	try {
		const parsed = JSON.parse(value || '{}')
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
	} catch {
		return {}
	}
}

/** Key for settings that apply to all lists and collections (board or list) */
const GLOBAL_VIEW_KEY = '*'

/** Views of a list or collection */
const VIEW_MODES = ['list', 'board', 'table', 'timeline']

/**
 * Returns the view settings for a key, filled with defaults.
 * Board or list is the same everywhere once chosen (global setting),
 * older per-list choices only count until then.
 *
 * @param {object} views All stored view settings
 * @param {string|null} key The key
 * @return {object} The view settings
 */
export function viewFor(views, key) {
	const view = { ...DEFAULT_VIEW, ...((key && views?.[key]) || {}) }
	const globalMode = views?.[GLOBAL_VIEW_KEY]?.mode
	if (VIEW_MODES.includes(globalMode)) {
		view.mode = globalMode
	}
	return view
}

/**
 * A change of the view settings by key, as the server merges it:
 * the mode for all lists and collections, the rest for the key
 *
 * @param {string} key The key of the current list or collection
 * @param {object} patch The changed settings (mode is stored globally)
 * @return {object} The changed settings by key
 */
export function viewsPatch(key, patch) {
	const { mode, ...rest } = patch
	const change = {}
	if (mode) {
		change[GLOBAL_VIEW_KEY] = { mode }
	}
	if (key && Object.keys(rest).length) {
		change[key] = rest
	}
	return change
}

/**
 * Applies a change of the view settings
 *
 * @param {object} views All stored view settings
 * @param {string} key The key of the current list or collection
 * @param {object} patch The changed settings (mode is stored globally)
 * @return {object} The new view settings
 */
export function patchViews(views, key, patch) {
	const changed = { ...views }
	for (const [changedKey, values] of Object.entries(viewsPatch(key, patch))) {
		changed[changedKey] = { ...(changed[changedKey] || {}), ...values }
	}
	return changed
}

/**
 * A change of the preferences or view settings as JSON for the server:
 * removed values (undefined) are sent as null, the server removes them too
 *
 * @param {object} patch The changed values
 * @return {string} The JSON
 */
export function settingPatchJson(patch) {
	return JSON.stringify(patch, (key, value) => value === undefined ? null : value)
}
