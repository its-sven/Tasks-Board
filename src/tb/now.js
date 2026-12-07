/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import moment from '@nextcloud/moment'
import { shallowRef } from 'vue'

/** How often the shared current time moves on (overdue, follow-up due, board columns) */
export const NOW_INTERVAL = 60 * 1000

const current = shallowRef(moment())
let users = 0
let timer = null

/** Moves the shared current time on */
function tick() {
	current.value = moment()
}

/**
 * Mixin with a reactive `now` that all views and cards share. One timer runs
 * while at least one component uses it, so states that depend on the time
 * (overdue, follow-up due, waiting) change without reloading the page.
 */
export const nowMixin = {
	computed: {
		/** @return {moment} The current time, at most one interval old */
		now() {
			return current.value
		},
		/**
		 * The current day: changes only at midnight, so what depends on the day
		 * alone (board columns) is not rebuilt every minute
		 *
		 * @return {string} YYYY-MM-DD
		 */
		today() {
			return current.value.format('YYYY-MM-DD')
		},
	},
	mounted() {
		users++
		if (users === 1) {
			tick()
			timer = setInterval(tick, NOW_INTERVAL)
		}
	},
	beforeUnmount() {
		users--
		if (users === 0) {
			clearInterval(timer)
			timer = null
		}
	},
}
