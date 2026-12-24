<!--
SPDX-FileCopyrightText: 2026 HorizonCambodge
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Small overlapping avatars of the assigned persons (list rows, cards, board rows)
-->
<template>
	<span v-if="people.length"
		class="tb-avatars"
		:title="tbHoverOn && $attrs['data-tb-preview'] ? null : title">
		<span class="tb-avatars__stack">
			<NcAvatar v-for="person in shown"
				:key="person.uid"
				:user="person.uid"
				:display-name="person.displayName"
				:size="size"
				:disable-menu="true"
				:disable-tooltip="true"
				:hide-status="true" />
			<span v-if="people.length > shown.length"
				class="tb-avatars__more"
				:style="{ height: size + 'px', minWidth: size + 'px' }">+{{ people.length - shown.length }}</span>
		</span>
		<span v-if="showName" class="tb-avatars__name">{{ names }}</span>
	</span>
</template>

<script>
import { peopleLabel } from '../assignee.js'
import { hoverTitleMixin } from '../hover.js'
import { tbt } from '../l10n.js'

import NcAvatar from '@nextcloud/vue/components/NcAvatar'

/** With more persons, the last place shows how many are left out */
const MAX_SHOWN = 3

export default {
	name: 'TbAvatars',
	components: {
		NcAvatar,
	},
	mixins: [hoverTitleMixin],
	props: {
		/** [{ uid, displayName }] */
		people: {
			type: Array,
			default: () => [],
		},
		size: {
			type: Number,
			default: 20,
		},
		showName: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		shown() {
			return this.people.slice(0, this.people.length > MAX_SHOWN ? MAX_SHOWN - 1 : MAX_SHOWN)
		},
		names() {
			return peopleLabel(this.people)
		},
		title() {
			return tbt('Assigned to {name}', { name: this.names })
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-avatars {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	flex-shrink: 0;
	min-width: 0;

	&__stack {
		display: inline-flex;
		align-items: center;
		flex-shrink: 0;

		> * + * {
			margin-inline-start: -5px;
			border-radius: 50%;
			box-shadow: 0 0 0 2px var(--color-main-background);
		}
	}

	&__more {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		z-index: 1;
		font-size: 10px;
		font-weight: bold;
		color: var(--color-text-maxcontrast);
		background-color: var(--color-background-dark);
	}

	&__name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}
</style>
