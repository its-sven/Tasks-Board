/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Lets the app see why the calendar server refused a request.
 *
 * The CalDAV library reports every failed request as a network error with the
 * status -1. Without this, a task that someone else changed in the meantime
 * (412) or deleted (404) looks the same as a server that cannot be reached.
 */

import axios from '@nextcloud/axios'
import { generateRemoteUrl } from '@nextcloud/router'

/** The answers the app reacts to */
const STATUSES = [404, 412]

/**
 * Hands the answer of the server on in the shape the library reads
 *
 * @param {object} error The error from axios
 * @return {Promise} Always rejected with the error
 */
export function passOnStatus(error) {
	const response = error?.response
	if (response && STATUSES.includes(response.status) && error.config?.url?.startsWith(generateRemoteUrl('dav'))) {
		// With a request on the error, the library drops status and headers
		error.request = undefined
		error.status = response.status
		error.headers = response.headers
		error.data = response.data
	}
	return Promise.reject(error)
}

axios.interceptors.response.use(undefined, passOnStatus)
