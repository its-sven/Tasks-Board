/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { tbt } from './l10n.js'

import CheckCircle from 'vue-material-design-icons/CheckCircle.vue'
import CircleHalfFull from 'vue-material-design-icons/CircleHalfFull.vue'
import CircleOutline from 'vue-material-design-icons/CircleOutline.vue'
import CloseCircleOutline from 'vue-material-design-icons/CloseCircleOutline.vue'
import TimerSandEmpty from 'vue-material-design-icons/TimerSandEmpty.vue'

/**
 * The five states of a task, in the order of the board columns.
 * The key is the board column (see boardColumn() in waiting.js).
 */
export const STATUS = {
	open: { label: 'Open', icon: CircleOutline },
	inProgress: { label: 'In progress', icon: CircleHalfFull },
	waiting: { label: 'Waiting', icon: TimerSandEmpty },
	done: { label: 'Done', icon: CheckCircle },
	cancelled: { label: 'Cancelled', icon: CloseCircleOutline },
}

/**
 * Whether a status means the task has not been started (RFC 10051 adds PENDING,
 * the default of new tasks there; Tasks Board treats it like NEEDS-ACTION)
 *
 * @param {string|null} status The STATUS of the task
 * @return {boolean}
 */
export function isNotStarted(status) {
	return status === null || status === undefined || status === 'NEEDS-ACTION' || status === 'PENDING'
}

/**
 * Whether a task failed (status FAILED from RFC 10051): shown in "Open", marked
 * red, and kept as it is until somebody chooses another state
 *
 * @param {object} task The task
 * @return {boolean}
 */
export function isFailed(task) {
	return task?.status === 'FAILED' && !task.completed
}

/**
 * Translated name of a state (board column), e.g. "In progress"
 *
 * @param {string} column The state (key of STATUS)
 * @return {string}
 */
export function statusLabel(column) {
	return STATUS[column] ? tbt(STATUS[column].label) : column
}

/**
 * The states to choose from, in column order. "Waiting" ends in "…", it asks for a follow-up date.
 *
 * @return {Array<{column: string, label: string, icon: object}>}
 */
export function statusChoices() {
	return Object.entries(STATUS).map(([column, status]) => ({ column, label: statusLabel(column) + (column === 'waiting' ? ' …' : ''), icon: status.icon }))
}
