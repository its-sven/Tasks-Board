<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
A comment field with @-mentions: after an "@" the persons with access to the
list are offered. The list is below the field (not floating), so it is never
cut off in the sidebar or on a phone. Focus stays in the field (ARIA
"aria-activedescendant"), used with arrow keys and Enter, mouse or touch.
-->
<template>
	<div class="tb-mention-input">
		<textarea ref="input"
			v-bind="$attrs"
			:value="modelValue"
			class="tb-comments__input"
			aria-autocomplete="list"
			:aria-controls="open ? listId : undefined"
			:aria-activedescendant="open ? listId + '-' + active : undefined"
			@input="onInput"
			@click="update"
			@keyup="onKeyup"
			@keydown="onKeydown"
			@blur="close" />
		<ul v-if="open"
			:id="listId"
			ref="list"
			class="tb-mention-input__list"
			role="listbox"
			:aria-label="tbt('Persons to mention')"
			@mousedown.prevent>
			<li v-for="(person, index) in matches"
				:id="listId + '-' + index"
				:key="person.uid"
				class="tb-mention-input__option"
				:class="{ 'tb-mention-input__option--active': index === active }"
				role="option"
				:aria-selected="index === active ? 'true' : 'false'"
				@mousemove="active = index"
				@click="choose(person)">
				<TbAvatar :person="person" :size="24" />
				<span class="tb-mention-input__name">{{ label(person) }}</span>
			</li>
		</ul>
		<span class="tb-mention-input__status" role="status">
			{{ open ? tbt('Persons found: {count}. Choose with the arrow keys and Enter.', { count: matches.length }) : '' }}
		</span>
	</div>
</template>

<script>
import { tbt } from '../l10n.js'
import { findMentions, insertMention, matchPeople, mentionLabel, mentionQuery } from '../mentions.js'
import TbAvatar from './TbAvatar.vue'

let fields = 0

export default {
	name: 'TbMentionInput',
	components: {
		TbAvatar,
	},
	inheritAttrs: false,
	props: {
		modelValue: {
			type: String,
			required: true,
		},
		/** Who can be mentioned: { uid, displayName } */
		people: {
			type: Array,
			default: () => [],
		},
		/** Who the text already mentions: { uid, label } */
		mentions: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['update:modelValue', 'mention', 'requestPeople', 'escape'],
	data() {
		return {
			listId: 'tb-mentions-' + ++fields,
			/** { start, query } while a name is typed */
			typed: null,
			/** Position of the "@" whose list was closed with Escape */
			dismissed: null,
			active: 0,
		}
	},
	computed: {
		matches() {
			return this.typed ? matchPeople(this.people, this.typed.query) : []
		},
		open() {
			return this.matches.length > 0
		},
	},
	watch: {
		open(open) {
			// On a phone the list may start below the visible part
			if (open) {
				this.$nextTick(() => this.$refs.list?.scrollIntoView?.({ block: 'nearest' }))
			}
		},
		active() {
			this.$nextTick(() => this.$refs.list?.children[this.active]?.scrollIntoView?.({ block: 'nearest' }))
		},
	},
	methods: {
		tbt,
		focus() {
			this.$refs.input?.focus()
		},
		label(person) {
			return mentionLabel(person, this.people, this.mentions)
		},
		close() {
			this.typed = null
		},
		update() {
			const input = this.$refs.input
			let typed = input.selectionStart === input.selectionEnd ? mentionQuery(input.value, input.selectionStart) : null
			// Behind a name that is already complete there is nothing to search
			if (typed && findMentions(input.value, this.mentions).some(place => place.start === typed.start && place.end < input.selectionStart)) {
				typed = null
			}
			// Closed with Escape: stays closed for this "@"
			if (typed?.start === this.dismissed) {
				typed = null
			} else {
				this.dismissed = null
			}
			if (typed?.start !== this.typed?.start || typed?.query !== this.typed?.query) {
				this.active = 0
				this.typed = typed
			}
			if (typed) {
				this.$emit('requestPeople')
			}
		},
		onInput(event) {
			this.$emit('update:modelValue', event.target.value)
			this.update()
		},
		onKeyup(event) {
			if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
				this.update()
			}
		},
		onKeydown(event) {
			if (event.isComposing) {
				return
			}
			if (event.key === 'Escape') {
				if (this.open) {
					event.preventDefault()
					event.stopPropagation()
					this.dismissed = this.typed.start
					this.close()
				} else {
					this.$emit('escape', event)
				}
				return
			}
			if (!this.open || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
				return
			}
			const count = this.matches.length
			if (event.key === 'ArrowDown') {
				this.active = (this.active + 1) % count
			} else if (event.key === 'ArrowUp') {
				this.active = (this.active - 1 + count) % count
			} else if (event.key === 'Enter') {
				this.choose(this.matches[this.active])
			} else {
				return
			}
			event.preventDefault()
			event.stopPropagation()
		},
		choose(person) {
			const input = this.$refs.input
			const label = this.label(person)
			const { text, caret } = insertMention(input.value, this.typed.start, input.selectionStart, label)
			this.close()
			this.$emit('mention', { uid: person.uid, label })
			this.$emit('update:modelValue', text)
			this.$nextTick(() => {
				input.focus()
				input.setSelectionRange(caret, caret)
			})
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-mention-input {
	width: 100%;

	&__list {
		max-height: 220px;
		overflow-y: auto;
		margin-top: 4px;
		padding: 4px;
		border: 1px solid var(--color-border-dark);
		border-radius: var(--border-radius-large);
		background: var(--color-main-background);
	}

	&__option {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: var(--default-clickable-area);
		padding: 4px 8px;
		border-radius: var(--border-radius);
		cursor: pointer;

		* {
			cursor: pointer;
		}

		&--active {
			background: var(--color-primary-element-light);
			color: var(--color-primary-element-light-text);
		}
	}

	&__name {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	&__status {
		position: absolute;
		overflow: hidden;
		clip-path: inset(50%);
		width: 1px;
		height: 1px;
		white-space: nowrap;
	}
}
</style>
