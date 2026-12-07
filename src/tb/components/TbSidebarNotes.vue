<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
The notes of a task at the bottom of the details tab of the sidebar
(instead of the separate notes tab of Nextcloud Tasks), and below them the
comments (TbComments).
-->
<template>
	<section v-if="!readOnly || task.note" id="tb-sidebar-notes" class="tb-sidebar-notes">
		<h3 class="tb-sidebar-notes__title">
			<TextBoxOutline :size="18" />
			{{ t('tasks', 'Notes') }}
		</h3>
		<TbNotesItem :value="task.note"
			:read-only="readOnly"
			:task="task"
			@set-value="({ task: target, value }) => $store.dispatch('setNote', { task: target, note: value })" />
	</section>
	<TbComments :task="task" :read-only="readOnly" />
</template>

<script>
import TbComments from './TbComments.vue'
import TbNotesItem from './TbNotesItem.vue'

import { translate as t } from '@nextcloud/l10n'

import TextBoxOutline from 'vue-material-design-icons/TextBoxOutline.vue'

export default {
	name: 'TbSidebarNotes',
	components: {
		TbComments,
		TbNotesItem,
		TextBoxOutline,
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
	methods: {
		t,
	},
}
</script>
