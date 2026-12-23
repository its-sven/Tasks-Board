<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Priority in the sidebar: one slim strip with 1 to 9 and "none", one tap saves.
Only the chosen value has a colour.
-->
<template>
	<div class="property__item tb-prio" :class="{ 'property__item--readonly': readOnly }">
		<div class="tb-field__head">
			<span class="tb-field__name">
				<FlagOutline :size="18" />
				{{ tbt('Priority') }}
			</span>
			<span class="tb-field__value" :class="current ? 'tb-field__value--' + group : 'tb-field__value--empty'">{{ valueText }}</span>
		</div>
		<div v-if="!readOnly"
			class="tb-prio__scale"
			role="radiogroup"
			:aria-label="tbt('Priority') + ' (' + tbt('1 = most important') + ')'"
			@keydown="onKeydown">
			<div v-for="part in scale"
				:key="part.group"
				role="presentation"
				class="tb-prio__group"
				:class="'tb-prio__group--' + part.group">
				<button v-for="item in part.values"
					:key="item.value"
					type="button"
					role="radio"
					class="tb-prio__choice tb-prio__value"
					:data-value="item.value"
					:aria-checked="current === item.value ? 'true' : 'false'"
					:aria-label="item.label"
					:title="item.label"
					:tabindex="tabValue === item.value ? 0 : -1"
					@click="choose(item.value)">
					<span class="tb-prio__number">{{ item.value }}</span>
				</button>
			</div>
			<button type="button"
				role="radio"
				class="tb-prio__choice tb-prio__none"
				data-value="0"
				:aria-checked="current === 0 ? 'true' : 'false'"
				:aria-label="tbt('No priority')"
				:title="tbt('No priority')"
				:tabindex="tabValue === 0 ? 0 : -1"
				@click="choose(0)">
				<span class="tb-prio__number" aria-hidden="true">–</span>
			</button>
		</div>
	</div>
</template>

<script>
import FlagOutline from 'vue-material-design-icons/FlagOutline.vue'
import { tbt } from '../l10n.js'
import { priorityGroup, priorityName, priorityScale } from '../priority.js'

export default {
	name: 'TbPriorityItem',

	components: {
		FlagOutline,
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
	computed: {
		scale() {
			return priorityScale()
		},
		current() {
			return +this.task.priority || 0
		},
		tabValue() {
			return this.current
		},
		valueText() {
			return this.current ? this.current + ' · ' + priorityName(this.group) : tbt('No priority')
		},
		group() {
			return priorityGroup(this.task)
		},
	},
	methods: {
		tbt,
		choose(value) {
			this.$store.dispatch('setPriority', { task: this.task, priority: value })
		},
		// Arrow keys only move the focus, Enter or Space saves
		onKeydown($event) {
			const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[$event.key]
			if (!step) {
				return
			}
			const buttons = [...$event.currentTarget.querySelectorAll('button')]
			const index = buttons.indexOf($event.target)
			if (index === -1) {
				return
			}
			$event.preventDefault()
			$event.stopPropagation()
			buttons[(index + step + buttons.length) % buttons.length].focus()
		},
	},
}
</script>
