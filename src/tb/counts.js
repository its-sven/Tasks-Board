/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Counters of the collections in the navigation (pure): one pass over all
 * tasks for all collections, instead of one pass per collection and lookup.
 */

import { isTaskInList, searchSubTasks } from '../store/storeHelper.js'
import { isFiltering } from './board.js'

/**
 * @param {Array} calendars The lists with tasks
 * @param {string[]} ids The collections to count
 * @param {object} options Options
 * @param {string} options.searchQuery The current search query
 * @param {object} options.filter The current filter
 * @return {object} Count per collection id
 */
export function countCollections(calendars, ids, { searchQuery = '', filter = { tags: [] } } = {}) {
	const counts = Object.fromEntries(ids.map(id => [id, 0]))
	const filtering = isFiltering(searchQuery, filter)
	for (const calendar of calendars) {
		for (const task of Object.values(calendar.tasks)) {
			// A task, or one of its subtasks, matches search and filter: checked once per task
			let matches = filtering ? undefined : true
			for (const id of ids) {
				if (!isTaskInList(task, id, false)) {
					continue
				}
				matches ??= task.matches(searchQuery, filter) || searchSubTasks(task, searchQuery, filter)
				if (matches) {
					counts[id]++
				}
			}
		}
	}
	return counts
}
