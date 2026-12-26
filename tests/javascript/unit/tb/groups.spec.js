/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import client from '../../../../src/services/cdav.js'
import { searchGroupsAndTeams, searchTeams, shareNewList, teamsAvailable } from '../../../../src/tb/groups.js'

import Axios from '@nextcloud/axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/services/cdav.js', () => ({
	default: { principalPropertySearchByDisplayname: vi.fn(), calendarHomes: [{ findAllCalendars: vi.fn() }] },
}))
vi.mock('@nextcloud/axios', () => ({ default: { get: vi.fn() } }))

const READ = '{http://owncloud.org/ns}read'
const WRITE = '{http://owncloud.org/ns}read-write'
const calendar = { id: 'new', url: '/dav/new/' }
const team = { id: 'principal:principals/circles/abc', shareeId: 'abc', displayName: 'Board', uri: 'principal:principals/circles/abc', isTeam: true }
const group = { id: 'principal:principals/groups/Youth team', shareeId: 'Youth team', displayName: 'Youth team', uri: 'principal:principals/groups/Youth team', isTeam: false }

const ocs = data => ({ data: { ocs: { meta: { status: 'ok' }, data } } })
const circle = (id, label) => ({ label, value: { shareWith: id } })
const server = (href, access) => client.calendarHomes[0].findAllCalendars.mockResolvedValue([
	{ url: calendar.url, shares: href ? [{ href, access: [access] }] : [] },
])
const fakeStore = () => ({ dispatch: vi.fn().mockResolvedValue(), commit: vi.fn() })

beforeEach(() => {
	vi.resetAllMocks()
	window.OC = { appswebroots: { circles: '/apps/circles' } }
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'debug').mockImplementation(() => {})
})
afterEach(() => {
	delete window.OC
})

describe('search for groups and teams', () => {
	it('finds both, sorted by name and each team once', async () => {
		client.principalPropertySearchByDisplayname.mockResolvedValue([
			{ calendarUserType: 'GROUP', groupId: 'Youth%20team', displayname: 'Youth team', principalScheme: 'principal:principals/groups/Youth%20team' },
			{ calendarUserType: 'INDIVIDUAL', userId: 'anna', displayname: 'Anna', principalScheme: 'principal:principals/users/anna' },
		])
		Axios.get.mockResolvedValue(ocs({ circles: [circle('abc', 'Board')], exact: { circles: [circle('abc', 'Board')] } }))
		expect(await searchGroupsAndTeams('o')).toEqual([team, group])
	})

	it('asks for no teams without the Teams app', async () => {
		window.OC = { appswebroots: {} }
		expect(teamsAvailable()).toBe(false)
		expect(await searchTeams('o')).toEqual([])
		expect(Axios.get).not.toHaveBeenCalled()
	})

	it('keeps the groups when the team search fails', async () => {
		client.principalPropertySearchByDisplayname.mockResolvedValue([
			{ calendarUserType: 'GROUP', groupId: 'Youth%20team', displayname: 'Youth team', principalScheme: 'principal:principals/groups/Youth%20team' },
		])
		Axios.get.mockRejectedValue(new Error('500'))
		expect(await searchGroupsAndTeams('y')).toEqual([group])
	})
})

describe('shareNewList', () => {
	it('shares with a team as circle and grants write access', async () => {
		const store = fakeStore()
		server(team.uri, WRITE)
		expect(await shareNewList(store, calendar, team, true)).toBe('shared')
		expect(store.dispatch).toHaveBeenNthCalledWith(1, 'shareCalendar', expect.objectContaining({ uri: team.uri, user: 'abc', isGroup: false, isCircle: true }))
		expect(store.dispatch).toHaveBeenNthCalledWith(2, 'toggleShareeWritable', { calendar, uri: team.uri, writeable: true })
	})

	it('shares read-only with a group, whatever the server writes for a space', async () => {
		const store = fakeStore()
		server('principal:principals/groups/Youth+team', READ)
		expect(await shareNewList(store, calendar, group, false)).toBe('shared')
		expect(store.dispatch).toHaveBeenCalledTimes(1)
		expect(store.dispatch).toHaveBeenCalledWith('shareCalendar', expect.objectContaining({ isGroup: true, isCircle: false }))
		expect(store.commit).not.toHaveBeenCalled()
	})

	it('reports a share the server silently ignored and takes it out of the list', async () => {
		const store = fakeStore()
		server(null)
		expect(await shareNewList(store, calendar, team, true)).toBe('failed')
		expect(store.commit).toHaveBeenCalledWith('removeSharee', { calendar, uri: team.uri })
	})

	it('reports a refused share', async () => {
		const store = fakeStore()
		store.dispatch.mockRejectedValue(new Error('403'))
		server(null)
		expect(await shareNewList(store, calendar, team, true)).toBe('failed')
		expect(store.commit).not.toHaveBeenCalled()
	})

	it('reports missing write access', async () => {
		const store = fakeStore()
		store.dispatch.mockResolvedValueOnce().mockRejectedValueOnce(new Error('500'))
		server(team.uri, READ)
		expect(await shareNewList(store, calendar, team, true)).toBe('readOnly')
		expect(store.commit).not.toHaveBeenCalled()
	})

	it('goes by the answers when the shares cannot be read back', async () => {
		client.calendarHomes[0].findAllCalendars.mockRejectedValue(new Error('offline'))
		expect(await shareNewList(fakeStore(), calendar, team, true)).toBe('shared')
	})
})
