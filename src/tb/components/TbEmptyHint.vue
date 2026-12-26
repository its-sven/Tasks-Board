<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Hint of the list view when it shows no task, instead of a blank area.
-->
<template>
	<p v-if="visible" class="tb-empty-hint">
		{{ text }}
	</p>
</template>

<script>
import { searchSubTasks } from '../../store/storeHelper.js'
import { isFiltering } from '../board.js'
import { tbt } from '../l10n.js'

export default {
	name: 'TbEmptyHint',
	props: {
		/** The lists the view shows */
		calendars: {
			type: Array,
			required: true,
		},
		/** The main tasks the view would show without search and filter */
		tasks: {
			type: Array,
			required: true,
		},
		collectionId: {
			type: String,
			default: null,
		},
	},
	computed: {
		/**
		 * Nothing is claimed before the tasks of all lists have arrived.
		 * Completed tasks only arrive on request.
		 *
		 * @return {boolean}
		 */
		loaded() {
			const key = this.collectionId === 'completed' ? 'loadedCompleted' : 'tbTasksLoaded'
			return this.calendars.length > 0 && this.calendars.every(calendar => calendar[key])
		},
		visible() {
			if (!this.loaded) {
				return false
			}
			const { searchQuery, filter } = this.$store.state.tasks
			// As the task rows decide whether they show up (TaskBody.vue)
			return !this.tasks.some(task => task.matches(searchQuery, filter) || searchSubTasks(task, searchQuery, filter))
		},
		text() {
			const { searchQuery, filter } = this.$store.state.tasks
			// The list only shows open tasks, but a search says nothing about them
			return this.collectionId === 'completed' || isFiltering(searchQuery, filter)
				? tbt('No tasks')
				: tbt('No open tasks')
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-empty-hint {
	color: var(--color-text-maxcontrast);
	text-align: center;
	margin-top: calc(6 * var(--default-grid-baseline));
}
</style>
