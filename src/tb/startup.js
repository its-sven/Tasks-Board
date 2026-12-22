/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * The lists arrive one by one at the start, and every one that is taken over
 * renders the view again. The first one is shown right away, the others are
 * taken over together: as soon as all of them are there, at the latest after
 * a short wait, so that a slow list does not hold back the others.
 */

/** Longest time a list that has arrived is held back (ms) */
export const MAX_HOLD = 1000

/**
 * @param {number} count Number of lists
 * @param {number} hold Longest wait after the first list (ms)
 * @return {{ready: Function, done: Function}} ready(id) resolves when the list may be taken over, done(id) reports a list that will not arrive anymore
 */
export function applyTogether(count, hold = MAX_HOLD) {
	const arrived = new Set()
	let timer = null
	let release
	const together = new Promise(resolve => { release = resolve })
	const done = id => {
		arrived.add(id)
		if (arrived.size >= count) {
			clearTimeout(timer)
			release()
		}
	}
	let first = true
	return {
		done,
		ready(id) {
			done(id)
			if (first) {
				first = false
				if (arrived.size < count) {
					timer = setTimeout(release, hold)
				}
				return Promise.resolve()
			}
			return together
		},
	}
}
