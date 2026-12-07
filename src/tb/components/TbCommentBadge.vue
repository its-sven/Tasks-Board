<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Speech bubble with the number of comments of a task (list rows); the newest
comment with its author in the tooltip. A click opens the comments in the sidebar.
-->
<template>
	<button v-if="count"
		type="button"
		class="tb-comment-badge no-nav"
		data-tb-preview="comments"
		:title="tbHoverOn ? null : title"
		:aria-label="title"
		@click.stop="$emit('open')">
		<CommentTextOutline :size="16" />
		<span class="tb-comment-badge__count">{{ count }}</span>
	</button>
</template>

<script>
import { commentAuthor, commentLine, latestComment } from '../comments.js'
import { hoverTitleMixin } from '../hover.js'
import { tbt } from '../l10n.js'

import CommentTextOutline from 'vue-material-design-icons/CommentTextOutline.vue'

export default {
	name: 'TbCommentBadge',
	components: {
		CommentTextOutline,
	},
	mixins: [hoverTitleMixin],
	props: {
		task: {
			type: Object,
			required: true,
		},
	},
	emits: ['open'],
	computed: {
		count() {
			return this.task._tbComments?.length || 0
		},
		title() {
			const latest = latestComment(this.task)
			if (!latest) {
				return ''
			}
			const author = commentAuthor(latest, tbt('Other app'))
			return tbt('Comments: {count}', { count: this.count }) + '\n' + (author ? author + ': ' : '') + commentLine(latest.text, 200)
		},
	},
}
</script>

<style lang="scss" scoped>
// Twice: the button rule of the server (margin: 3px) is more specific
.tb-comment-badge.tb-comment-badge {
	display: inline-flex;
	flex: 0 0 auto;
	align-items: center;
	gap: 2px;
	min-height: 0;
	margin: 0;
	padding: 0 2px;
	border: none;
	background: none;
	color: var(--color-text-maxcontrast);
	font: inherit;
	font-size: 12px;
	cursor: pointer;

	&:hover,
	&:focus-visible {
		color: var(--color-main-text);
	}
}
</style>
