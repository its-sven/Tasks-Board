/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { passOnStatus } from '../../../../src/tb/davErrors.js'

import { describe, expect, it, vi } from 'vitest'

vi.mock('@nextcloud/axios', () => ({ default: { interceptors: { response: { use: vi.fn() } } } }))
vi.mock('@nextcloud/router', () => ({ generateRemoteUrl: name => 'https://cloud.example.com/remote.php/' + name }))

/**
 * @param {number|null} status The status, null without an answer
 * @param {string} url The address
 * @return {object} An error as axios throws it
 */
function failed(status, url = 'https://cloud.example.com/remote.php/dav/calendars/anna/work/1.ics') {
	return { request: {}, config: { url }, response: status ? { status, headers: { etag: '"2"' }, data: 'body' } : undefined }
}

describe('errors of the calendar server', () => {
	it('passes on a conflict and a missing task', async () => {
		for (const status of [404, 412]) {
			await expect(passOnStatus(failed(status))).rejects.toMatchObject({ request: undefined, status, headers: { etag: '"2"' }, data: 'body' })
		}
	})

	it('leaves other errors alone', async () => {
		for (const error of [failed(null), failed(500), failed(412, 'https://cloud.example.com/apps/other')]) {
			await expect(passOnStatus(error)).rejects.toBe(error)
			expect(error.request).toEqual({})
		}
	})
})
