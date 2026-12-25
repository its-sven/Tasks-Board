<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Comments of a task in the sidebar (below the notes): the current state of
the work, newest first, with author and time. Everyone with write access can
comment; only the author can change or remove a comment. "@" mentions a person
with access to the list (see mentions.js).
-->
<template>
	<section v-if="!readOnly || comments.length" id="tb-sidebar-comments" class="tb-comments">
		<h3 class="tb-comments__title">
			<CommentTextMultipleOutline :size="18" />
			{{ tbt('Comments') }}
			<span v-if="comments.length" class="tb-comments__count">{{ comments.length }}</span>
		</h3>
		<form v-if="!readOnly" class="tb-comments__new" @submit.prevent="add">
			<TbMentionInput ref="input"
				v-model="draft"
				rows="2"
				:maxlength="maxLength"
				:placeholder="tbt('Current state or comment …')"
				:aria-label="tbt('New comment')"
				:disabled="busy"
				:people="people"
				:mentions="draftMentions"
				@mention="draftMentions.push($event)"
				@request-people="loadPeople"
				@keydown.enter.ctrl.prevent="add"
				@keydown.enter.meta.prevent="add" />
			<NcButton type="submit"
				variant="primary"
				size="small"
				class="tb-comments__send"
				:disabled="!draft.trim() || busy"
				:title="tbt('Send (Ctrl+Enter)')">
				{{ tbt('Send') }}
			</NcButton>
		</form>
		<ul v-if="comments.length" class="tb-comments__list">
			<li v-for="comment in shown"
				:key="comment.id"
				class="tb-comments__item"
				:data-comment-id="comment.id">
				<div class="tb-comments__head">
					<TbAvatar v-if="comment.author"
						:person="{ uid: comment.author, displayName: comment.authorName || comment.author }"
						:size="22" />
					<span class="tb-comments__author">{{ authorName(comment) }}</span>
					<time v-if="comment.created"
						class="tb-comments__time"
						:datetime="comment.created"
						:title="exactTime(comment)">{{ relativeTime(comment.created) }}</time>
					<span v-if="comment.edited" class="tb-comments__edited" :title="tbt('Edited {time}', { time: exactTime({ created: comment.edited }) })">
						{{ tbt('(edited)') }}
					</span>
					<NcActions v-if="!readOnly && canChange(comment)"
						class="tb-comments__menu"
						variant="tertiary"
						:aria-label="tbt('Comment actions')">
						<NcActionButton :close-after-click="true" @click="startEdit(comment)">
							<template #icon>
								<PencilOutline :size="20" />
							</template>
							{{ tbt('Edit') }}
						</NcActionButton>
						<NcActionButton :close-after-click="true" @click="remove(comment)">
							<template #icon>
								<TrashCanOutline :size="20" />
							</template>
							{{ tbt('Delete') }}
						</NcActionButton>
					</NcActions>
				</div>
				<form v-if="editing === comment.id" class="tb-comments__edit" @submit.prevent="saveEdit(comment)">
					<TbMentionInput ref="editInput"
						v-model="editText"
						rows="3"
						:maxlength="maxLength"
						:aria-label="tbt('Edit comment')"
						:disabled="busy"
						:people="people"
						:mentions="editMentions"
						@mention="editMentions.push($event)"
						@request-people="loadPeople"
						@escape="cancelEdit"
						@keydown.enter.ctrl.prevent="saveEdit(comment)"
						@keydown.enter.meta.prevent="saveEdit(comment)" />
					<div class="tb-comments__edit-buttons">
						<NcButton size="small" :disabled="busy" @click="editing = null">
							{{ tbt('Cancel') }}
						</NcButton>
						<NcButton type="submit"
							variant="primary"
							size="small"
							:disabled="!editText.trim() || busy">
							{{ tbt('Save') }}
						</NcButton>
					</div>
				</form>
				<!-- eslint-disable-next-line vue/no-v-html -- sanitized by DOMPurify, names escaped in renderComment() -->
				<div v-else class="tb-comments__text tb-note" v-html="html(comment)" />
			</li>
		</ul>
		<NcButton v-if="hiddenCount"
			variant="tertiary"
			size="small"
			class="tb-comments__more"
			@click="showAll = true">
			{{ tbt('Show all ({count})', { count: comments.length }) }}
		</NcButton>
	</section>
</template>

<script>
import { canChangeComment, COMMENT_MAX_LENGTH } from '../comments.js'
import { tbt } from '../l10n.js'
import { renderComment } from '../mentions.js'
import { nowMixin } from '../now.js'
import TbAvatar from './TbAvatar.vue'
import TbMentionInput from './TbMentionInput.vue'

import { getCurrentUser } from '@nextcloud/auth'
import { showError } from '@nextcloud/dialogs'
import moment from '@nextcloud/moment'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcButton from '@nextcloud/vue/components/NcButton'

import CommentTextMultipleOutline from 'vue-material-design-icons/CommentTextMultipleOutline.vue'
import PencilOutline from 'vue-material-design-icons/PencilOutline.vue'
import TrashCanOutline from 'vue-material-design-icons/TrashCanOutline.vue'

/** Comments shown before "Show all" */
const SHOWN = 5

export default {
	name: 'TbComments',
	components: {
		CommentTextMultipleOutline,
		NcActionButton,
		NcActions,
		NcButton,
		PencilOutline,
		TbAvatar,
		TbMentionInput,
		TrashCanOutline,
	},
	mixins: [nowMixin],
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
	data() {
		return {
			draft: '',
			/** Who was chosen with "@": { uid, label } */
			draftMentions: [],
			editMentions: [],
			busy: false,
			editing: null,
			editText: '',
			showAll: false,
			maxLength: COMMENT_MAX_LENGTH,
		}
	},
	computed: {
		people() {
			return this.$store.getters.tbAssigneesFor(this.task.calendar?.id)
		},
		comments() {
			return this.task._tbComments || []
		},
		shown() {
			return this.showAll ? this.comments : this.comments.slice(0, SHOWN)
		},
		hiddenCount() {
			return this.showAll ? 0 : Math.max(0, this.comments.length - SHOWN)
		},
	},
	watch: {
		'task.key'() {
			this.draft = ''
			this.draftMentions = []
			this.editing = null
			this.showAll = false
		},
	},
	methods: {
		tbt,
		canChange(comment) {
			return canChangeComment(comment, getCurrentUser()?.uid || null)
		},
		authorName(comment) {
			return comment.authorName || comment.author || tbt('Other app')
		},
		relativeTime(time) {
			const value = moment(time)
			// Not in the future because of a clock a little ahead
			return (value.isAfter(this.now) ? this.now : value).from(this.now)
		},
		exactTime(comment) {
			return moment(comment.created).format('LLL')
		},
		html(comment) {
			return renderComment(comment.text, comment.mentions)
		},
		loadPeople() {
			this.$store.dispatch('loadTbAssignees', { calendar: this.task.calendar })
		},
		cancelEdit(event) {
			// Escape closes the editor, not the sidebar
			event.preventDefault()
			event.stopPropagation()
			this.editing = null
		},
		async add() {
			const text = this.draft.trim()
			if (!text || this.busy) {
				return
			}
			this.busy = true
			try {
				await this.$store.dispatch('tbAddComment', { task: this.task, text, mentions: [...this.draftMentions] })
				this.draft = ''
				this.draftMentions = []
			} catch (error) {
				console.error(error)
				showError(tbt('Could not save the comment.'))
			} finally {
				this.busy = false
				this.$nextTick(() => this.$refs.input?.focus())
			}
		},
		startEdit(comment) {
			this.editing = comment.id
			this.editText = comment.text
			this.editMentions = [...(comment.mentions || [])]
			// A moment later: the closing menu takes the focus back first
			setTimeout(() => {
				const input = Array.isArray(this.$refs.editInput) ? this.$refs.editInput[0] : this.$refs.editInput
				input?.focus()
			}, 150)
		},
		async saveEdit(comment) {
			if (!this.editText.trim() || this.busy) {
				return
			}
			this.busy = true
			try {
				await this.$store.dispatch('tbEditComment', { task: this.task, id: comment.id, text: this.editText, mentions: [...this.editMentions] })
				this.editing = null
			} catch (error) {
				console.error(error)
				showError(tbt('Could not save the comment.'))
			} finally {
				this.busy = false
			}
		},
		async remove(comment) {
			if (this.busy) {
				return
			}
			this.busy = true
			try {
				await this.$store.dispatch('tbRemoveComment', { task: this.task, id: comment.id })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not delete the comment.'))
			} finally {
				this.busy = false
			}
		},
	},
}
</script>
