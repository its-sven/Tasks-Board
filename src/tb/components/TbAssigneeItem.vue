<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Sidebar row "Assigned to": one or several persons with access to the list.
-->
<template>
	<div class="property__item tb-assignee"
		:class="{ 'property__item--readonly': readOnly }">
		<span class="tb-assignee__icon">
			<AccountOutline :size="20" />
		</span>
		<div v-if="readOnly" class="tb-assignee__readonly">
			<TbAvatars v-if="assignees.length"
				:people="assignees"
				:size="20"
				show-name />
			<span v-else class="tb-assignee__empty">{{ tbt('Not assigned') }}</span>
		</div>
		<NcSelectUsers v-else
			class="tb-assignee__select"
			:model-value="selected"
			:multiple="true"
			:options="options"
			:loading="loading"
			:input-label="tbt('Assigned to')"
			:label-outside="true"
			:aria-label-clear-selected="tbt('Remove assignment')"
			@update:model-value="change" />
		<!-- NcSelect shows no placeholder when several entries can be chosen -->
		<span v-if="!readOnly && !assignees.length" class="tb-assignee__hint" aria-hidden="true">{{ tbt('Assign to …') }}</span>
	</div>
</template>

<script>
import { tbt } from '../l10n.js'
import { assigneesOf } from '../assignee.js'
import TbAvatars from './TbAvatars.vue'

import { showError } from '@nextcloud/dialogs'
import NcSelectUsers from '@nextcloud/vue/components/NcSelectUsers'

import AccountOutline from 'vue-material-design-icons/AccountOutline.vue'

/**
 * @param {object} person { uid, displayName, email }
 * @return {object} Option for NcSelectUsers
 */
function toOption(person) {
	return {
		id: person.uid,
		user: person.uid,
		displayName: person.displayName || person.uid,
		subname: person.email || '',
		email: person.email || '',
		// Passed on to the avatar: no user status request per person
		hideStatus: true,
	}
}

export default {
	name: 'TbAssigneeItem',
	components: {
		AccountOutline,
		NcSelectUsers,
		TbAvatars,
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
		assignees() {
			return assigneesOf(this.task)
		},
		people() {
			return this.$store.getters.tbAssigneesFor(this.task.calendar.id)
		},
		loading() {
			return !!this.$store.state.tbAssignment.assignees[this.task.calendar.id]?.loading
		},
		options() {
			const options = this.people.map(toOption)
			// Keep showing assignees who no longer have access (e.g. share removed)
			const missing = this.assignees.filter(person => !options.some(option => option.id === person.uid))
			return [...missing.map(toOption), ...options]
		},
		selected() {
			return this.assignees.map(person => this.options.find(option => option.id === person.uid))
		},
	},
	watch: {
		'task.calendar.id': {
			immediate: true,
			handler() {
				if (!this.readOnly) {
					this.$store.dispatch('loadTbAssignees', { calendar: this.task.calendar })
				}
			},
		},
	},
	methods: {
		tbt,
		async change(options) {
			const people = (options || []).map(option => ({ uid: option.id, displayName: option.displayName, email: option.email }))
			try {
				await this.$store.dispatch('setTbAssignees', { task: this.task, people })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the assignment.'))
			}
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-assignee {
	position: relative;
	display: flex;
	align-items: center;
	width: 100%;
	min-height: var(--default-clickable-area);
	padding: 0 6px;
	color: var(--color-text-lighter);

	&__icon {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: var(--default-clickable-area);
		height: var(--default-clickable-area);
		opacity: .7;
	}

	&__select {
		flex-grow: 1;
		min-width: 0;
		margin: 0 !important;
	}

	&__readonly {
		display: flex;
		align-items: center;
		min-width: 0;
		padding-inline-start: 8px;
		color: var(--color-main-text);
	}

	&__hint {
		position: absolute;
		inset-inline-start: 8px;
		color: var(--color-text-maxcontrast);
		pointer-events: none;
	}

	&__select:is(.vs--open, :focus-within) + &__hint {
		display: none;
	}

	&__empty {
		color: var(--color-text-maxcontrast);
	}
}
</style>
