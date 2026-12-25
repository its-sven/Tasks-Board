<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Preview when pointing at a symbol of a list row, board card or table row (one
instance for the whole app). Symbols carry data-tb-preview="<kind>", the task
comes from the closest data-task-key. Opens after a short rest on the symbol or
when the symbol gets the focus; the pointer can move into it. Closes on
leaving, a click elsewhere, dragging, scrolling and Esc. Not on touch screens;
off in the settings.
-->
<template>
	<!-- In the body: the app content is the reference of position: fixed and cuts off what sticks out.
	     app-tasks_board brings the colours of Tasks Board (also dark) along. -->
	<Teleport to="body">
		<div v-if="kind && task && hasContent"
			:id="cardId"
			ref="card"
			class="tb-hover app-tasks_board"
			:class="'tb-hover--' + kind"
			role="tooltip"
			:style="style"
			@pointerenter="cancelHide"
			@pointerleave="scheduleHide">
			<div class="tb-hover__head">
				<span class="tb-hover__kind">{{ heading }}</span>
				<span class="tb-hover__task">{{ task.summary }}</span>
			</div>

			<!-- Notes -->
			<!-- eslint-disable-next-line vue/no-v-html -- sanitized by DOMPurify (renderReadOnly) -->
			<div v-if="kind === 'notes'" class="tb-hover__body tb-hover__note tb-note" v-html="noteHtml" />

			<!-- Checklist -->
			<ul v-else-if="kind === 'checklist'" class="tb-hover__body tb-hover__list">
				<li v-for="(item, index) in checklist"
					:key="index"
					class="tb-hover__item"
					:class="{ 'tb-hover__item--done': item.checked }">
					<CheckboxMarkedOutline v-if="item.checked" :size="16" />
					<CheckboxBlankOutline v-else :size="16" />
					<span class="tb-hover__text">{{ item.text }}</span>
				</li>
			</ul>

			<!-- Subtasks -->
			<ul v-else-if="kind === 'subtasks'" class="tb-hover__body tb-hover__list">
				<li v-for="sub in subtasks"
					:key="sub.key"
					class="tb-hover__item"
					:class="{ 'tb-hover__item--done': sub.closed }">
					<CloseCircleOutline v-if="sub.status === 'CANCELLED'" :size="16" />
					<CheckCircleOutline v-else-if="sub.completed" :size="16" />
					<CircleOutline v-else :size="16" />
					<span class="tb-hover__text">{{ sub.summary }}</span>
					<span v-if="!sub.closed && sub.dueMoment && sub.dueMoment.isValid()" class="tb-hover__meta">{{ shortDate(sub.dueMoment) }}</span>
					<span v-if="sub._tbAssignees.length" class="tb-hover__meta">{{ peopleLabel(sub._tbAssignees) }}</span>
				</li>
			</ul>

			<!-- Comments: the newest three -->
			<ul v-else-if="kind === 'comments'" class="tb-hover__body tb-hover__comments">
				<li v-for="comment in comments" :key="comment.id" class="tb-hover__comment">
					<div class="tb-hover__meta">
						<strong>{{ commentAuthor(comment, tbt('Other app')) }}</strong>
						<span v-if="comment.created"> · {{ ago(comment.created) }}</span>
					</div>
					<div class="tb-hover__text tb-hover__text--wrap">
						{{ commentLine(comment.text, 300) }}
					</div>
				</li>
				<li v-if="task._tbComments.length > comments.length" class="tb-hover__meta">
					{{ tbt('{count} more', { count: task._tbComments.length - comments.length }) }}
				</li>
			</ul>

			<!-- Dependencies -->
			<div v-else-if="kind === 'deps'" class="tb-hover__body">
				<template v-for="group in depGroups" :key="group.key">
					<div v-if="group.lines.length" class="tb-hover__group">
						<div class="tb-hover__group-title">
							{{ group.title }}
						</div>
						<div v-for="line in group.lines"
							:key="line.task.key"
							class="tb-hover__dep"
							:class="{ 'tb-hover__dep--conflict': line.conflict, 'tb-hover__item--done': line.task.closed }">
							<span class="tb-hover__text">{{ line.task.summary }}</span>
							<span class="tb-hover__meta">
								{{ line.label }}<template v-if="line.task.closed"> · {{ tbt('Done') }}</template><template v-else-if="line.task.dueMoment && line.task.dueMoment.isValid()"> · {{ shortDate(line.task.dueMoment) }}</template>
							</span>
							<span v-if="line.conflict" class="tb-hover__alert">{{ tbt('The dates do not fit') }}</span>
						</div>
					</div>
				</template>
			</div>

			<!-- Follow-up -->
			<div v-else-if="kind === 'followUp'" class="tb-hover__body tb-hover__facts">
				<div>{{ followUpText }}</div>
				<div v-if="followUpRelative" class="tb-hover__meta">
					{{ followUpRelative }}
				</div>
				<div v-if="waitingTagShown" class="tb-hover__meta">
					{{ tbt('Waiting tag: {tag}', { tag: waitingTagShown }) }}
				</div>
				<div v-if="waitsFor.length" class="tb-hover__group">
					<div class="tb-hover__group-title">
						{{ tbt('Waits for') }}
					</div>
					<div v-for="other in waitsFor" :key="other.key" class="tb-hover__text">
						{{ other.summary }}
					</div>
				</div>
				<div v-if="comments.length" class="tb-hover__group">
					<div class="tb-hover__group-title">
						{{ tbt('Latest comment') }}
					</div>
					<div class="tb-hover__text tb-hover__text--wrap">
						{{ commentLine(comments[0].text, 200) }}
					</div>
				</div>
			</div>

			<!-- Dates -->
			<div v-else-if="kind === 'dates'" class="tb-hover__body tb-hover__facts">
				<div v-if="validStart">
					{{ tbt('Start') }}: {{ longDate(task.startMoment) }}
				</div>
				<div v-if="validDue">
					{{ tbt('Due') }}: {{ longDate(task.dueMoment) }}
				</div>
				<div v-if="dueRelative" :class="{ 'tb-hover__alert': dueDays < 0 && !task.closed }">
					{{ dueRelative }}
				</div>
				<div v-if="duration" class="tb-hover__meta">
					{{ duration === 1 ? tbt('1 day') : tbt('{count} days', { count: duration }) }}
				</div>
			</div>

			<!-- Assigned persons -->
			<div v-else-if="kind === 'assignee'" class="tb-hover__body tb-hover__facts">
				<div v-for="person in task._tbAssignees" :key="person.uid">
					<div><strong>{{ person.displayName }}</strong></div>
					<div v-if="person.email" class="tb-hover__meta">
						{{ person.email }}
					</div>
					<div v-if="assignedBy(person)" class="tb-hover__meta">
						{{ tbt('Assigned by {name}', { name: assignedBy(person) }) }}
					</div>
				</div>
			</div>

			<!-- Progress -->
			<div v-else-if="kind === 'progress'" class="tb-hover__body tb-hover__facts">
				<div>{{ tbt('{percent} % completed', { percent: task.completed ? 100 : task.complete }) }}</div>
				<div class="tb-hover__meta">
					{{ fromSubtasks ? tbt('Calculated from the subtasks') : tbt('Set by hand') }}
				</div>
			</div>

			<!-- Reminders -->
			<ul v-else-if="kind === 'alarms'" class="tb-hover__body tb-hover__list">
				<li v-for="(text, index) in alarmTexts" :key="index" class="tb-hover__item">
					<BellOutline :size="16" />
					<span class="tb-hover__text tb-hover__text--wrap">{{ text }}</span>
				</li>
			</ul>
		</div>
	</Teleport>
</template>

<script>
import { mapICALAlarmsToAlarmObjects } from '../../models/alarm.js'
import { formatAlarm } from '../../utils/dateStrings.js'
import { loadCompletedSubtasks } from '../closed.js'
import { commentAuthor, commentLine } from '../comments.js'
import { shortDate } from '../dates.js'
import { canHover, checklistItems, daysFromToday, dependencyLines, durationDays, HIDE_DELAY, hoverPreviewOn, previewPosition, previewSubtasks, progressFromSubtasks, SHOW_DELAY, taskByKey } from '../hover.js'
import { tbt } from '../l10n.js'
import { peopleLabel } from '../assignee.js'
import { renderReadOnly } from '../markdown.js'
import { nowMixin } from '../now.js'
import { followUpDate, followUpState, followUpTime, hasWaitingTag, isFollowUpAlarm, waitingTag } from '../waiting.js'

import { getCanonicalLocale } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'

import BellOutline from 'vue-material-design-icons/BellOutline.vue'
import CheckboxBlankOutline from 'vue-material-design-icons/CheckboxBlankOutline.vue'
import CheckboxMarkedOutline from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import CheckCircleOutline from 'vue-material-design-icons/CheckCircleOutline.vue'
import CircleOutline from 'vue-material-design-icons/CircleOutline.vue'
import CloseCircleOutline from 'vue-material-design-icons/CloseCircleOutline.vue'

const HEADINGS = {
	notes: 'Notes',
	checklist: 'Checklist',
	subtasks: 'Subtasks',
	comments: 'Comments',
	deps: 'Dependencies',
	followUp: 'Follow-up',
	dates: 'Dates',
	assignee: 'Assigned to',
	progress: 'Progress',
	alarms: 'Reminders',
}

/**
 * @param {Element} element The focused element
 * @return {boolean} Whether the focus is shown, i.e. it came from the keyboard
 */
function focusVisible(element) {
	try {
		return element.matches(':focus-visible')
	} catch {
		return true
	}
}

export default {
	name: 'TbHoverCard',
	components: {
		BellOutline,
		CheckboxBlankOutline,
		CheckboxMarkedOutline,
		CheckCircleOutline,
		CircleOutline,
		CloseCircleOutline,
	},
	mixins: [nowMixin],
	data() {
		return {
			cardId: 'tb-hover-card',
			kind: null,
			taskKey: null,
			anchor: null,
			position: null,
			showTimer: null,
			hideTimer: null,
			pending: null,
		}
	},
	computed: {
		enabled() {
			return hoverPreviewOn(this.$store.getters.tbPrefs) && canHover()
		},
		task() {
			return this.taskKey ? taskByKey(this.$store.getters.getTaskCalendars, this.taskKey) : null
		},
		heading() {
			return tbt(HEADINGS[this.kind] || '')
		},
		style() {
			return this.position
				? { left: this.position.left + 'px', top: this.position.top + 'px' }
				: { left: '-9999px', top: '0px' }
		},
		hasContent() {
			const task = this.task
			switch (this.kind) {
			case 'notes': return !!task.note
			case 'checklist': return this.checklist.length > 0
			case 'subtasks': return this.subtasks.length > 0
			case 'comments': return this.comments.length > 0
			case 'deps': return this.depGroups.some(group => group.lines.length)
			case 'followUp': return !!this.followUpText
			case 'dates': return this.validStart || this.validDue
			case 'assignee': return task._tbAssignees.length > 0
			case 'progress': return true
			case 'alarms': return this.alarmTexts.length > 0
			default: return false
			}
		},
		noteHtml() {
			return renderReadOnly(this.task.note)
		},
		checklist() {
			return checklistItems(this.task.note)
		},
		subtasks() {
			return previewSubtasks(this.task)
		},
		comments() {
			return (this.task._tbComments || []).slice(0, 3)
		},
		depGroups() {
			const { before, after } = dependencyLines(this.task, this.$store.getters)
			return [
				{ key: 'before', title: tbt('Waits for'), lines: before },
				{ key: 'after', title: tbt('Then'), lines: after },
			]
		},
		followUp() {
			return this.task.closed ? null : followUpState(this.task, this.now)
		},
		followUpText() {
			if (!this.followUp) {
				return ''
			}
			if (this.followUp === 'noDate') {
				return tbt('Waiting without follow-up date')
			}
			// The time of the reminder; a follow-up by the old rule (start date) has none
			const time = followUpTime(this.task)
			const date = shortDate(followUpDate(this.task, this.now)) + (time ? ', ' + time.format('LT') : '')
			return this.followUp === 'reached' ? tbt('Follow-up reached {date}', { date }) : tbt('Follow-up {date}', { date })
		},
		followUpRelative() {
			return this.followUp === 'pending' || this.followUp === 'reached' ? this.relative(daysFromToday(followUpDate(this.task, this.now), this.now)) : ''
		},
		/** Open tasks this one waits for (dependencies) */
		waitsFor() {
			return dependencyLines(this.task, this.$store.getters).before.map(line => line.task).filter(other => !other.closed)
		},
		waitingTagShown() {
			return hasWaitingTag(this.task) ? waitingTag() : ''
		},
		validStart() {
			return !!this.task.startMoment?.isValid()
		},
		validDue() {
			return !!this.task.dueMoment?.isValid()
		},
		dueDays() {
			return this.validDue ? daysFromToday(this.task.dueMoment, this.now) : null
		},
		dueRelative() {
			if (this.dueDays === null || this.task.closed) {
				return ''
			}
			if (this.dueDays < 0) {
				return this.dueDays === -1 ? tbt('1 day overdue') : tbt('{count} days overdue', { count: -this.dueDays })
			}
			if (this.dueDays === 0) {
				return tbt('Due today')
			}
			return this.dueDays === 1 ? tbt('Due tomorrow') : tbt('Due in {count} days', { count: this.dueDays })
		},
		duration() {
			const days = durationDays(this.task)
			return days && days > 1 ? days : null
		},
		fromSubtasks() {
			return progressFromSubtasks(this.task, this.$store.getters.tbPrefs)
		},
		alarmTexts() {
			const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
			const locale = getCanonicalLocale().toLocaleLowerCase()
			return mapICALAlarmsToAlarmObjects(this.task.alarms || []).map(alarm => {
				const text = formatAlarm(alarm, this.task.allDay, zone, locale)
				return isFollowUpAlarm(alarm.alarmComponent) ? tbt('Follow-up: {reminder}', { reminder: text }) : text
			})
		},
	},
	watch: {
		$route() {
			this.hide()
		},
		enabled(value) {
			if (!value) {
				this.hide()
			}
		},
	},
	mounted() {
		document.addEventListener('pointerover', this.onPointerOver)
		document.addEventListener('pointerout', this.onPointerOut)
		document.addEventListener('focusin', this.onFocusIn)
		document.addEventListener('focusout', this.onFocusOut)
		document.addEventListener('pointerdown', this.onPointerDown, true)
		document.addEventListener('dragstart', this.hide, true)
		document.addEventListener('scroll', this.onScroll, true)
		document.addEventListener('keydown', this.onKeyDown)
	},
	beforeUnmount() {
		document.removeEventListener('pointerover', this.onPointerOver)
		document.removeEventListener('pointerout', this.onPointerOut)
		document.removeEventListener('focusin', this.onFocusIn)
		document.removeEventListener('focusout', this.onFocusOut)
		document.removeEventListener('pointerdown', this.onPointerDown, true)
		document.removeEventListener('dragstart', this.hide, true)
		document.removeEventListener('scroll', this.onScroll, true)
		document.removeEventListener('keydown', this.onKeyDown)
		this.hide()
	},
	methods: {
		peopleLabel,
		/**
		 * @param {object} person An assigned person
		 * @return {string} Who assigned the task to that person ('' for themselves)
		 */
		assignedBy(person) {
			const uid = person.assignedBy
			if (!uid || uid === person.uid) {
				return ''
			}
			const people = this.$store.state.tbAssignment?.assignees?.[this.task.calendar.id]?.people || []
			return people.find(other => other.uid === uid)?.displayName || uid
		},
		tbt,
		shortDate,
		commentAuthor,
		commentLine,
		/**
		 * @param {moment} date A date
		 * @return {string} The date with weekday
		 */
		longDate(date) {
			return this.task.allDay ? date.format('dddd, LL') : date.format('dddd, LL LT')
		},
		/**
		 * @param {string} iso A time
		 * @return {string} How long ago
		 */
		ago(iso) {
			const value = moment(iso)
			return (value.isAfter(this.now) ? this.now : value).from(this.now)
		},
		/**
		 * @param {number|null} days Days from today
		 * @return {string}
		 */
		relative(days) {
			if (days === null) {
				return ''
			}
			if (days === 0) {
				return tbt('Today')
			}
			if (days > 0) {
				return days === 1 ? tbt('Tomorrow') : tbt('In {count} days', { count: days })
			}
			return days === -1 ? tbt('Yesterday') : tbt('{count} days ago', { count: -days })
		},
		/**
		 * The symbol and task an element belongs to
		 *
		 * @param {EventTarget} target The element
		 * @return {{anchor: Element, kind: string, key: string}|null}
		 */
		targetOf(target) {
			const anchor = target instanceof Element ? target.closest('[data-tb-preview]') : null
			const key = anchor?.closest('[data-task-key]')?.dataset.taskKey
			return anchor && key ? { anchor, kind: anchor.dataset.tbPreview, key } : null
		},
		inCard(target) {
			return !!(this.$refs.card && target instanceof Node && this.$refs.card.contains(target))
		},
		onPointerOver(event) {
			if (event.pointerType === 'touch' || !this.enabled || this.inCard(event.target)) {
				return
			}
			// The symbol was re-rendered away while its preview was open
			if (this.anchor && !this.anchor.isConnected) {
				this.hide()
			}
			const found = this.targetOf(event.target)
			if (!found) {
				return
			}
			if (found.anchor === this.anchor) {
				this.cancelHide()
				return
			}
			// A button is pressed: dragging, no preview
			if (event.buttons) {
				return
			}
			this.scheduleShow(found, SHOW_DELAY)
		},
		onPointerOut(event) {
			const found = this.targetOf(event.target)
			if (!found) {
				return
			}
			// Still on the same symbol, or into the preview
			if (event.relatedTarget instanceof Node && (found.anchor.contains(event.relatedTarget) || this.inCard(event.relatedTarget))) {
				return
			}
			if (this.pending?.anchor === found.anchor) {
				this.cancelShow()
			}
			if (found.anchor === this.anchor) {
				this.scheduleHide()
			}
		},
		onFocusIn(event) {
			if (!this.enabled || this.inCard(event.target)) {
				return
			}
			const found = this.targetOf(event.target)
			if (!found) {
				return
			}
			// A symbol that is a button itself sits inside its anchor: only for the keyboard,
			// a click opens its menu
			const inner = found.anchor !== event.target
			if (inner && !(found.anchor.hasAttribute('data-tb-preview-inner') && focusVisible(event.target))) {
				return
			}
			this.scheduleShow({ ...found, focused: event.target }, 0)
		},
		onFocusOut(event) {
			const stays = event.relatedTarget instanceof Node && this.anchor?.contains(event.relatedTarget)
			if (this.anchor?.contains(event.target) && !stays && !this.inCard(event.relatedTarget)) {
				this.scheduleHide()
			}
		},
		onPointerDown(event) {
			this.cancelShow()
			if (!this.inCard(event.target)) {
				this.hide()
			}
		},
		onScroll(event) {
			if (this.kind && !this.inCard(event.target)) {
				this.hide()
			}
		},
		onKeyDown(event) {
			if (event.key === 'Escape' && this.kind) {
				this.hide()
			} else if ((event.key === 'Enter' || event.key === ' ') && this.anchor?.hasAttribute('data-tb-preview-inner')) {
				// The badge opens its menu
				this.hide()
			}
		},
		scheduleShow(found, delay) {
			this.cancelShow()
			this.pending = found
			this.showTimer = setTimeout(() => this.show(found), delay)
		},
		cancelShow() {
			clearTimeout(this.showTimer)
			this.showTimer = null
			this.pending = null
		},
		scheduleHide() {
			this.cancelHide()
			this.hideTimer = setTimeout(this.hide, HIDE_DELAY)
		},
		cancelHide() {
			clearTimeout(this.hideTimer)
			this.hideTimer = null
		},
		async show({ anchor, kind, key, focused }) {
			this.pending = null
			if (!anchor.isConnected) {
				return
			}
			this.cancelHide()
			this.unlinkAnchor()
			this.anchor = anchor
			// What a screen reader is on: the button inside the anchor, if it has the focus
			this.described = focused || anchor
			this.kind = kind
			this.taskKey = key
			this.position = null
			await this.$nextTick()
			if (!this.$refs.card || this.anchor !== anchor) {
				return
			}
			this.described.setAttribute('aria-describedby', this.cardId)
			this.place()
			// The completed subtasks are loaded when a task is opened; the preview shows them too
			if (kind === 'subtasks' && this.task) {
				loadCompletedSubtasks(this.$store, this.task)
					.then(() => this.$nextTick())
					.then(() => this.anchor === anchor && this.place())
					.catch(console.error)
			}
		},
		/** Puts the preview next to its symbol */
		place() {
			const card = this.$refs.card
			if (!card || !this.anchor) {
				return
			}
			this.position = previewPosition(this.anchor.getBoundingClientRect(), { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight })
		},
		unlinkAnchor() {
			if (this.described?.getAttribute('aria-describedby') === this.cardId) {
				this.described.removeAttribute('aria-describedby')
			}
			this.described = null
		},
		hide() {
			this.cancelShow()
			this.cancelHide()
			this.unlinkAnchor()
			this.anchor = null
			this.kind = null
			this.taskKey = null
			this.position = null
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-hover {
	position: fixed;
	z-index: 100000;
	display: flex;
	flex-direction: column;
	width: max-content;
	min-width: 200px;
	max-width: min(340px, calc(100vw - 16px));
	max-height: 380px;
	padding: 8px 12px 10px;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large, 12px);
	background-color: var(--color-main-background);
	box-shadow: 0 2px 12px var(--color-box-shadow);
	color: var(--color-main-text);
	font-size: 13px;
	line-height: 1.4;

	&__head {
		display: flex;
		flex-direction: column;
		margin-bottom: 6px;
	}

	&__kind {
		color: var(--color-text-maxcontrast);
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	&__task {
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	&__body {
		min-height: 0;
		overflow-y: auto;
	}

	&__note {
		max-height: 320px;
	}

	&__list,
	&__comments {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	&__item {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 2px 0;

		&--done .tb-hover__text {
			color: var(--color-text-maxcontrast);
			text-decoration: line-through;
		}
	}

	&__text {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;

		&--wrap {
			overflow-wrap: anywhere;
			white-space: normal;
		}
	}

	&__meta {
		flex: 0 0 auto;
		color: var(--color-text-maxcontrast);
		font-size: 12px;
	}

	&__comment + &__comment {
		margin-top: 6px;
		padding-top: 6px;
		border-top: 1px solid var(--color-border);
	}

	&__group + &__group {
		margin-top: 8px;
	}

	&__group-title {
		color: var(--color-text-maxcontrast);
		font-size: 12px;
		font-weight: 600;
	}

	&__dep {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 6px;
		padding: 2px 0;

		&--conflict .tb-hover__text {
			color: var(--tb-viz-overdue);
		}
	}

	&__alert {
		color: var(--tb-viz-overdue);
		font-size: 12px;
	}

	&__facts > div + div {
		margin-top: 2px;
	}
}
</style>
