<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Progress in the sidebar: a bar that is set directly.
Set in steps of 5; a value in between from another app stays until the bar is moved.
Saved when released; with the keyboard shortly after the last key or on leaving.
-->
<template>
	<div class="property__item tb-progress" :class="{ 'property__item--readonly': readOnly }">
		<span class="tb-named__name">
			<ProgressCheck :size="18" />
			{{ tbt('Progress') }}
		</span>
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
			@input="onInput"
			@change="schedule"
			@keydown="onKeydown"
			@pointerdown="keyboard = false"
			@pointerup="schedule"
			@pointercancel="cancel"
			@blur="flush">
		<span class="tb-progress__value" :class="{ 'tb-progress__value--empty': !shown }">{{ shown }} %</span>
	</div>
</template>

<script>
import ProgressCheck from 'vue-material-design-icons/ProgressCheck.vue'
import { tbt } from '../l10n.js'
import { clampPercent, snapPercent, stepPercent } from '../percent.js'

export default {
	name: 'TbProgressItem',

	components: {
		ProgressCheck,
	},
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
		tbt,
		onInput($event) {
			this.draft = snapPercent($event.target.value)
			$event.target.value = this.draft
		},
		onKeydown($event) {
			const next = stepPercent(this.shown, $event.key)
			if (next === null || this.readOnly) {
				return
			}
			$event.preventDefault()
			$event.stopPropagation()
			this.keyboard = true
			this.draft = next
			$event.target.value = next
			this.schedule()
		},
		schedule() {
			clearTimeout(this.timer)
			if (this.keyboard) {
				this.timer = setTimeout(() => this.flush(), 700)
			} else {
				this.flush()
			}
		},
		// A touch that turns into scrolling must not change the value
		cancel($event) {
			$event.target.value = clampPercent(this.task.complete)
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
