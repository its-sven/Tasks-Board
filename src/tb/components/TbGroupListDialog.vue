<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
New list for a group or team in one step. In Nextcloud a list always belongs to a
person (CalDAV calendars live below principals/users/…); groups and teams can
only get shares. So the list is created for the current person and shared right
away. Without the Teams app only groups are offered.
-->
<template>
	<NcDialog :name="texts.title"
		:open="true"
		size="normal"
		:buttons="buttons"
		class="tb-group-list"
		@update:open="onOpen">
		<div class="tb-group-list__form" @keydown.esc="onEscape">
			<NcTextField ref="name"
				v-model="name"
				class="tb-group-list__name"
				:label="tbt('Name of the list')"
				:error="!!nameError"
				:helper-text="nameError"
				@keydown.enter.prevent="create" />
			<div class="tb-group-list__color">
				<span class="tb-group-list__label">{{ tbt('Color') }}</span>
				<Colorpicker :selected-color="color" @color-selected="color = $event" />
			</div>
			<div class="tb-group-list__group">
				<label class="tb-group-list__label" for="tb-group-list-group">{{ texts.field }}</label>
				<NcSelect v-model="group"
					input-id="tb-group-list-group"
					:options="groups"
					:loading="searching"
					:filterable="false"
					:placeholder="texts.search"
					label="displayName"
					:append-to-body="false"
					@search="search">
					<template v-for="slot in ['option', 'selected-option']" #[slot]="option" :key="slot">
						<span class="tb-group-list__option">
							<GoogleCirclesCommunities v-if="option.isTeam" :size="20" />
							<AccountGroupOutline v-else :size="20" />
							<span class="tb-group-list__option-name">{{ option.displayName }}</span>{{ ' ' }}
							<span v-if="teams" class="tb-group-list__option-kind">{{ option.isTeam ? tbt('Team') : tbt('Group') }}</span>
						</span>
					</template>
					<template #no-options>
						{{ query.length < 1 ? texts.type : texts.none }}
					</template>
				</NcSelect>
			</div>
			<NcCheckboxRadioSwitch v-model="writable">
				{{ tbt('Members can edit the tasks') }}
			</NcCheckboxRadioSwitch>
			<p class="tb-group-list__hint">
				{{ texts.hint }}
			</p>
		</div>
	</NcDialog>
</template>

<script>
import Colorpicker from '../../components/AppNavigation/Colorpicker.vue'
import { searchGroupsAndTeams, shareNewList, teamsAvailable } from '../groups.js'
import { tbt } from '../l10n.js'

import { showError, showSuccess } from '@nextcloud/dialogs'
import { emit } from '@nextcloud/event-bus'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcTextField from '@nextcloud/vue/components/NcTextField'

import debounce from 'debounce'
import AccountGroupOutline from 'vue-material-design-icons/AccountGroupOutline.vue'
import GoogleCirclesCommunities from 'vue-material-design-icons/GoogleCirclesCommunities.vue'

export default {
	name: 'TbGroupListDialog',
	components: {
		AccountGroupOutline,
		Colorpicker,
		GoogleCirclesCommunities,
		NcCheckboxRadioSwitch,
		NcDialog,
		NcSelect,
		NcTextField,
	},
	inject: {
		$OCA: { default: () => window.OCA || {} },
	},
	emits: ['close'],
	data() {
		return {
			name: '',
			color: this.$OCA?.Theming?.color || '#0082C9',
			group: null,
			groups: [],
			query: '',
			searching: false,
			writable: true,
			busy: false,
			teams: teamsAvailable(),
		}
	},
	computed: {
		texts() {
			if (this.teams) {
				return {
					title: tbt('New list for a group or team'),
					field: tbt('Group or team'),
					search: tbt('Search for a group or team…'),
					type: tbt('Type to search for a group or team.'),
					none: tbt('No group or team found.'),
					hint: tbt('The list belongs to you and is shared with the group or team. All its members see it in their lists, also people who join later.'),
				}
			}
			return {
				title: tbt('New list for a group'),
				field: tbt('Group'),
				search: tbt('Search for a group…'),
				type: tbt('Type to search for a group.'),
				none: tbt('No group found.'),
				hint: tbt('The list belongs to you and is shared with the group. Everyone in the group sees it in their lists, also people who join the group later.'),
			}
		},
		nameError() {
			const name = this.name.trim()
			if (name && this.$store.getters.isCalendarNameUsed(name)) {
				return tbt('The name "{name}" is already used.', { name })
			}
			return ''
		},
		buttons() {
			return [
				{ label: tbt('Cancel'), callback: () => this.$emit('close') },
				{
					label: tbt('Create and share'),
					variant: 'primary',
					disabled: this.busy || !this.name.trim() || !!this.nameError || !this.group,
					callback: () => {
						this.create()
						// Keep the dialog open until the list exists
						return false
					},
				},
			]
		},
	},
	mounted() {
		this.$nextTick(() => this.$refs.name?.focus?.())
	},
	methods: {
		tbt,
		/**
		 * The dialog of Nextcloud ignores Escape in input fields
		 *
		 * @param {KeyboardEvent} event The key press
		 */
		onEscape(event) {
			// An open list of results closes first
			if (!event.isComposing && !event.target.closest('.vs--open')) {
				this.$emit('close')
			}
		},
		onOpen(open) {
			if (!open) {
				this.$emit('close')
			}
		},
		search: debounce(async function(query) {
			this.query = query || ''
			if (this.query.length < 1) {
				this.groups = []
				this.searching = false
				return
			}
			this.searching = true
			const searched = this.query
			const results = await searchGroupsAndTeams(searched)
			// A slower, older search must not replace the newer one
			if (searched === this.query) {
				this.groups = results
				this.searching = false
			}
		}, 400),
		async create() {
			const displayName = this.name.trim()
			if (this.busy || !displayName || this.nameError || !this.group) {
				return
			}
			this.busy = true
			let calendar = null
			try {
				calendar = await this.$store.dispatch('appendCalendar', { displayName, color: this.color })
				if (!calendar) {
					throw new Error('The list was not created')
				}
			} catch (error) {
				console.error(error)
				showError(tbt('The list could not be created.'))
				this.busy = false
				return
			}
			const group = this.group
			const vars = { list: displayName, group: group.displayName }
			const result = await shareNewList(this.$store, calendar, group, this.writable)
			if (result === 'shared') {
				showSuccess(tbt('List "{list}" created and shared with "{group}".', vars))
			} else if (result === 'readOnly') {
				showError(tbt('The list was created and shared with "{group}", but its members cannot edit the tasks yet. You can change this in the menu of the list.', vars))
			} else {
				showError(tbt('The list was created, but it could not be shared with "{group}". You can share it in the menu of the list.', vars))
			}
			this.busy = false
			this.$emit('close')
			await this.$router.push({ name: 'calendars', params: { calendarId: calendar.id } })
			// On narrow screens the navigation lies over the new list
			if (window.matchMedia('(max-width: 1024px)').matches) {
				emit('toggle-navigation', { open: false })
			}
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-group-list {
	&__form {
		display: flex;
		flex-direction: column;
		gap: calc(3 * var(--default-grid-baseline));
		padding-bottom: var(--default-grid-baseline);
	}

	&__label {
		display: block;
		margin-bottom: 4px;
		font-weight: 600;
	}

	&__color {
		display: flex;
		flex-direction: column;
	}

	&__group :deep(.v-select) {
		width: 100%;
	}

	&__option {
		display: flex;
		align-items: center;
		gap: calc(2 * var(--default-grid-baseline));
		width: 100%;
		min-width: 0;
	}

	&__option-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	&__option-kind {
		margin-inline-start: auto;
		color: var(--color-text-maxcontrast);
	}

	// The highlighted entry has its own text colour
	:deep(.vs__dropdown-option--highlight) &__option-kind {
		color: inherit;
	}

	&__hint {
		color: var(--color-text-maxcontrast);
	}
}
</style>
