/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import client from '../services/cdav.js'
import { urldecode } from '../utils/url.js'

import Axios from '@nextcloud/axios'
import { generateOcsUrl } from '@nextcloud/router'

const TEAM_PREFIX = 'principal:principals/circles/'

/**
 * Whether the Teams app (circles) is enabled for the current person
 *
 * @return {boolean}
 */
export function teamsAvailable() {
	return !!window.OC?.appswebroots?.circles
}

/**
 * Searches groups by name (like the share dialog of a list)
 *
 * @param {string} query The search
 * @return {Promise<Array>} [{ id, shareeId, displayName, uri, isTeam }]
 */
export async function searchGroups(query) {
	let results
	try {
		results = await client.principalPropertySearchByDisplayname(query)
	} catch (error) {
		console.debug('Tasks Board: group search failed', error)
		return []
	}
	return results
		.filter(result => result.calendarUserType === 'GROUP')
		.map(result => {
			const groupId = urldecode(result.groupId)
			const uri = urldecode(result.principalScheme)
			return { id: uri, shareeId: groupId, displayName: result.displayname || groupId, uri, isTeam: false }
		})
}

/**
 * Searches teams by name, the same way the share menu of a list does
 *
 * @param {string} query The search
 * @return {Promise<Array>} [{ id, shareeId, displayName, uri, isTeam }]
 */
export async function searchTeams(query) {
	if (!teamsAvailable()) {
		return []
	}
	let data
	try {
		const response = await Axios.get(generateOcsUrl('apps/files_sharing/api/v1/') + 'sharees', {
			params: { format: 'json', search: query, perPage: 200, itemType: 'principals' },
		})
		if (response.data.ocs.meta.status === 'failure') {
			return []
		}
		data = response.data.ocs.data
	} catch (error) {
		console.debug('Tasks Board: team search failed', error)
		return []
	}
	const teams = new Map()
	for (const circle of [...(data.exact?.circles ?? []), ...(data.circles ?? [])]) {
		const uri = TEAM_PREFIX + circle.value.shareWith
		teams.set(uri, { id: uri, shareeId: circle.value.shareWith, displayName: circle.label, uri, isTeam: true })
	}
	return [...teams.values()]
}

/**
 * Groups and teams in one list, sorted by name
 *
 * @param {string} query The search
 * @return {Promise<Array>}
 */
export async function searchGroupsAndTeams(query) {
	const [groups, teams] = await Promise.all([searchGroups(query), searchTeams(query)])
	return [...groups, ...teams].sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/**
 * The server writes group names in a share differently than the search does
 *
 * @param {string} uri A principal scheme
 * @return {string}
 */
function comparable(uri) {
	return urldecode(uri).replaceAll('+', ' ')
}

/**
 * The share as the server has stored it
 *
 * @param {object} calendar The list
 * @param {string} uri The principal scheme of the group or team
 * @return {Promise<object|null|undefined>} null: not shared, undefined: could not be read
 */
async function readShare(calendar, uri) {
	try {
		const all = await client.calendarHomes[0].findAllCalendars()
		const dav = all.find(entry => entry.url === calendar.url)
		if (!dav) {
			return undefined
		}
		return (dav.shares || []).find(share => comparable(share.href) === comparable(uri)) ?? null
	} catch (error) {
		console.debug('Tasks Board: reading the shares failed', error)
		return undefined
	}
}

/**
 * Shares a new list with a group or team. Nextcloud answers "OK" also when it
 * ignores a share (for example a team the person is no member of), so the
 * result is read back from the server.
 *
 * @param {object} store The store
 * @param {object} calendar The new list
 * @param {object} target A result of the search
 * @param {boolean} writable Whether the members may edit the tasks
 * @return {Promise<'shared'|'readOnly'|'failed'>} readOnly: shared, but the write access is missing
 */
export async function shareNewList(store, calendar, target, writable) {
	const { uri, shareeId, displayName, isTeam } = target
	const sharee = { calendar, user: shareeId, displayName, uri, isGroup: !isTeam, isCircle: isTeam }
	let shared = false
	let canWrite = false
	try {
		await store.dispatch('shareCalendar', sharee)
		shared = true
		if (writable) {
			await store.dispatch('toggleShareeWritable', { calendar, uri, writeable: true })
			canWrite = true
		}
	} catch (error) {
		console.error(error)
	}

	const stored = await readShare(calendar, uri)
	if (stored === null) {
		if (shared) {
			store.commit('removeSharee', { calendar, uri })
		}
		return 'failed'
	}
	if (stored) {
		const storedWrite = !!stored.access?.[0]?.endsWith('read-write')
		if (!shared) {
			store.commit('shareCalendar', sharee)
		}
		if (storedWrite !== canWrite) {
			store.commit('updateShareeWritable', { calendar, uri })
		}
		shared = true
		canWrite = storedWrite
	}
	if (!shared) {
		return 'failed'
	}
	return writable && !canWrite ? 'readOnly' : 'shared'
}
