<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Native date field that does not save while a date is being typed: browsers
report a complete value after every typed digit. It emits "commit" on Enter,
on leaving the field or on a choice in the calendar, and "cancel" on Esc.
-->
<template>
	<input type="date"
		:value="value"
		@keydown="onKeydown"
		@pointerdown="typing = false"
		@change="onChange"
		@blur="onBlur">
</template>

<script>
export default {
	name: 'TbDateInput',
	props: {
		/** The stored date as YYYY-MM-DD, or empty */
		value: {
			type: String,
			default: '',
		},
		/** What the date belongs to; handed back with "commit" */
		context: {
			type: Object,
			default: null,
		},
	},
	emits: ['commit', 'cancel'],
	created() {
		this.typing = false
		this.pending = null
		// The parent may have moved on when the field reports
		this.target = this.context
	},
	/** The menu around the field can close at any time (click outside, scrolling) */
	beforeUnmount() {
		this.commit()
	},
	methods: {
		/** Forget what was typed, another choice was made */
		discard() {
			this.pending = null
		},
		commit() {
			const value = this.pending
			this.pending = null
			// A year below 1900 is one that is still being typed
			if (value && value !== this.value && Number(value.slice(0, 4)) >= 1900) {
				this.$emit('commit', value, this.target)
			}
		},
		onKeydown(event) {
			if (event.key === 'Escape') {
				event.preventDefault()
				event.stopPropagation()
				this.discard()
				this.$emit('cancel')
				return
			}
			// Keep the menu around the field from using arrows, Home, End and Tab
			event.stopPropagation()
			if (event.key === 'Enter') {
				event.preventDefault()
				this.pending = event.target.value
				this.commit()
			} else if (event.key !== 'Tab') {
				this.typing = true
			}
		},
		onChange(event) {
			this.pending = event.target.value
			// Without typing, the value comes from the calendar of the browser
			if (!this.typing) {
				this.commit()
			}
		},
		onBlur(event) {
			// Moving to another entry of the same menu is not leaving yet
			if (!event.relatedTarget?.closest?.('[role="menu"]')) {
				this.commit()
			}
		},
	},
}
</script>
