<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
The newest comment of a task on one line (board cards): author, beginning of
the text and how long ago. The whole comment is in the tooltip.
-->
<template>
	<p v-if="latest"
		class="tb-comment-line"
		data-tb-preview="comments"
		:title="tbHoverOn ? null : title">
		<CommentTextOutline :size="14" class="tb-comment-line__icon" />
		<span class="tb-comment-line__text">
			<strong v-if="author">{{ author }}:</strong>
			{{ line }}
		</span>
		<time v-if="latest.created" class="tb-comment-line__time" :datetime="latest.created">{{ ago }}</time>
	</p>
</template>

<script>
import { commentAuthor, commentLine, latestComment } from '../comments.js'
import { hoverTitleMixin } from '../hover.js'
import { tbt } from '../l10n.js'
import { nowMixin } from '../now.js'

import moment from '@nextcloud/moment'

import CommentTextOutline from 'vue-material-design-icons/CommentTextOutline.vue'

export default {
	name: 'TbCommentLine',
	components: {
		CommentTextOutline,
	},
	mixins: [nowMixin, hoverTitleMixin],
	props: {
		task: {
			type: Object,
			required: true,
		},
	},
	computed: {
		latest() {
			return latestComment(this.task)
		},
		author() {
			return commentAuthor(this.latest, tbt('Other app'))
		},
		line() {
			return commentLine(this.latest?.text, 90)
		},
		title() {
			return (this.author ? this.author + ': ' : '') + commentLine(this.latest?.text, 600)
		},
		ago() {
			const value = moment(this.latest.created)
			// Not in the future because of a clock a little ahead
			return (value.isAfter(this.now) ? this.now : value).from(this.now)
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-comment-line {
	display: flex;
	align-items: baseline;
	gap: 4px;
	margin: 4px 0 0;
	color: var(--color-text-maxcontrast);
	font-size: 12px;
	line-height: 16px;

	&__icon {
		flex: 0 0 auto;
		align-self: center;
	}

	&__text {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;

		strong {
			font-weight: 600;
		}
	}

	&__time {
		flex: 0 0 auto;
		white-space: nowrap;
	}
}
</style>
