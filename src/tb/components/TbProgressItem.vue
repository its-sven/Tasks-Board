<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Progress in the sidebar: a bar that is set directly.
Saved when released; with the keyboard shortly after the last key or on leaving.
-->
<template>
	<div class="property__item tb-progress" :class="{ 'property__item--readonly': readOnly }">
		<div class="tb-field__head">
			<span class="tb-field__name">{{ tbt('Progress') }}</span>
			<span class="tb-field__value" :class="{ 'tb-field__value--empty': !shown }">{{ t('tasks', '{percent} % completed', { percent: shown }) }}</span>
		</div>
		<input type="range"
			class="tb-progress__bar"
			min="0"
			max="100"
			step="1"
			:value="shown"
			:disabled="readOnly"
			:style="{ '--tb-percent': shown + '%' }"
			:aria-label="tbt('Progress')"
			:aria-valuetext="shown + ' %'"
			@input="draft = clampPercent($event.target.value)"
			@change="schedule"
			@keydown="keyboard = true"
			@pointerdown="keyboard = false"
			@pointercancel="cancel"
			@blur="flush">
	</div>
</template>

<script>
import { tbt } from '../l10n.js'
import { clampPercent } from '../percent.js'

import { translate as t } from '@nextcloud/l10n'

export default {
	name: 'TbProgressItem',
	props: {
		task: {
			type: Object,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
	},
	data() {
		return {
			draft: null,
			keyboard: false,
		}
	},
	computed: {
		shown() {
			return this.draft ?? clampPercent(this.task.complete)
		},
	},
	watch: {
		// Save for the task the bar was moved on before showing another one
		task(newTask, oldTask) {
			this.flush(null, oldTask)
		},
	},
	beforeUnmount() {
		this.flush()
	},
	methods: {
		t,
		tbt,
		clampPercent,
		schedule() {
			clearTimeout(this.timer)
			if (this.keyboard) {
				this.timer = setTimeout(() => this.flush(), 700)
			} else {
				this.flush()
			}
		},
		// A touch that turns into scrolling must not change the value
		cancel() {
			this.draft = null
		},
		flush(event, task = this.task) {
			clearTimeout(this.timer)
			if (this.draft === null) {
				return
			}
			const complete = this.draft
			this.draft = null
			if (!this.readOnly) {
				this.$store.dispatch('setPercentComplete', { task, complete })
			}
		},
	},
}
</script>
