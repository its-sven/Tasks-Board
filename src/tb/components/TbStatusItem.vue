<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<MultiselectItem class="tb-status-item"
		:value="current"
		:options="options"
		:disabled="disabled"
		:placeholder="t('tasks', 'Select a status')"
		icon="IconPulse"
		@change-value="select" />
	<TbWaitDialog v-if="waitDialog"
		:task="task"
		@confirm="confirmWait"
		@cancel="waitDialog = false" />
</template>

<script>
import MultiselectItem from '../../components/AppSidebar/MultiselectItem.vue'
import { tbt } from '../l10n.js'
import { nowMixin } from '../now.js'
import { isFailed, statusChoices, statusLabel } from '../status.js'
import { boardColumn } from '../waiting.js'
import TbWaitDialog from './TbWaitDialog.vue'

import { showError } from '@nextcloud/dialogs'
import { translate as t } from '@nextcloud/l10n'

/**
 * The status of a task as one of the five board states
 * (Open, In progress, Waiting, Done, Cancelled)
 */
export default {
	name: 'TbStatusItem',
	components: {
		MultiselectItem,
		TbWaitDialog,
	},
	mixins: [nowMixin],
	inheritAttrs: false,
	props: {
		task: {
			type: Object,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	data() {
		return {
			waitDialog: false,
		}
	},
	computed: {
		options() {
			return statusChoices().map(({ column, label, icon }) => ({
				displayName: label,
				type: column,
				icon,
				optionClass: 'tb-status-option tb-status-option--' + column,
			}))
		},
		column() {
			return boardColumn(this.task, this.now)
		},
		current() {
			const option = this.options.find(entry => entry.type === this.column)
			if (!option) {
				return null
			}
			// RFC 10051: a failed task is open, marked as failed
			const label = statusLabel(option.type) + (isFailed(this.task) ? ' · ' + tbt('Failed') : '')
			return { ...option, displayName: label }
		},
	},
	methods: {
		t,
		async select(option) {
			if (option.type === 'waiting') {
				// Also when the task already waits: pick a new follow-up date
				this.waitDialog = true
				return
			}
			// "Open" on a failed task opens it again normally
			if (option.type === this.column && !isFailed(this.task)) {
				return
			}
			await this.move({ column: option.type })
		},
		async confirmWait(date) {
			this.waitDialog = false
			await this.move({ column: 'waiting', waitUntil: date })
		},
		async move(change) {
			try {
				await this.$store.dispatch('moveTaskToBoardColumn', { task: this.task, ...change })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
	},
}
</script>
