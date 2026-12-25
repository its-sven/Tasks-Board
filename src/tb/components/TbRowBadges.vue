<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
What Tasks Board adds to a row of the list (next to the date): the closed
subtasks, a failed task, the comments, the follow-up, the dependencies and the
assigned person.
-->
<template>
	<span v-if="showCount && count.total"
		class="tb-subcount"
		data-tb-preview="subtasks"
		:title="tbHoverOn ? null : tbt('{done} of {total} subtasks done', count)">
		<FileTreeOutline :size="16" />
		{{ count.done }}/{{ count.total }}
	</span>
	<TbFailedBadge :task="task" />
	<TbCommentBadge :task="task" @open="showComments" />
	<TbFollowUpBadge :task="task" class="no-nav" />
	<TbDependencyBadge :task="task" />
	<TbAvatars :people="task._tbAssignees" class="tb-row-avatar" data-tb-preview="assignee" />
</template>

<script>
import { hoverTitleMixin } from '../hover.js'
import { tbt } from '../l10n.js'
import { subtaskCount } from '../progress.js'
import { openComments } from '../route.js'
import TbAvatars from './TbAvatars.vue'
import TbCommentBadge from './TbCommentBadge.vue'
import TbDependencyBadge from './TbDependencyBadge.vue'
import TbFailedBadge from './TbFailedBadge.vue'
import TbFollowUpBadge from './TbFollowUpBadge.vue'

import FileTreeOutline from 'vue-material-design-icons/FileTreeOutline.vue'

export default {
	name: 'TbRowBadges',
	components: {
		FileTreeOutline,
		TbAvatars,
		TbCommentBadge,
		TbDependencyBadge,
		TbFailedBadge,
		TbFollowUpBadge,
	},
	mixins: [hoverTitleMixin],
	props: {
		task: {
			type: Object,
			required: true,
		},
		/** Show the number of subtasks (while they are closed) */
		showCount: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		count() {
			return subtaskCount(this.task)
		},
	},
	methods: {
		tbt,
		showComments() {
			openComments(this, this.task)
		},
	},
}
</script>
