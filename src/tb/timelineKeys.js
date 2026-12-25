/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Keyboard operation of the timeline: one tab stop, the arrow keys walk the
 * rows, Shift+arrows move a bar, S and E change its start and end. Alt, Ctrl
 * and Cmd stay with the browser, the system and screen readers.
 * Mixin for TbTimeline; the changes go the same way as dragging (onDragEnd).
 */

import { tbt } from './l10n.js'

/** How long after the last key the change is sent */
export const KEY_DELAY = 1000

/**
 * @param {KeyboardEvent} event The event on a row
 * @return {object|null} What the key does
 */
export function timelineKey(event) {
	const { key, shiftKey, altKey, ctrlKey, metaKey } = event
	if (altKey || ctrlKey || metaKey) {
		return null
	}
	const letter = key.length === 1 ? key.toLowerCase() : null
	if (letter === 's' || letter === 'e') {
		return { type: 'shift', edge: letter === 's' ? 'start' : 'end', days: shiftKey ? -1 : 1 }
	}
	if (shiftKey) {
		return key === 'ArrowLeft' || key === 'ArrowRight'
			? { type: 'shift', edge: 'move', days: key === 'ArrowLeft' ? -1 : 1 }
			: null
	}
	switch (key) {
	case 'ArrowDown':
	case 'j': return { type: 'focus', to: 'next' }
	case 'ArrowUp':
	case 'k': return { type: 'focus', to: 'previous' }
	case 'Home': return { type: 'focus', to: 'first' }
	case 'End': return { type: 'focus', to: 'last' }
	case 'ArrowLeft': return { type: 'expand', expanded: false }
	case 'ArrowRight': return { type: 'expand', expanded: true }
	case 'Enter': return { type: 'open' }
	case 'Escape': return { type: 'cancel' }
	default: return null
	}
}

/**
 * A bar keeps at least one day
 *
 * @param {object} span { start, end } of the bar
 * @param {string} edge 'move', 'start' or 'end'
 * @param {number} days Days to move
 * @return {number} Days possible
 */
export function clampDays(span, edge, days) {
	const length = span.end.diff(span.start, 'days')
	if (edge === 'start') {
		return Math.min(days, length)
	}
	return edge === 'end' ? Math.max(days, -length) : days
}

/**
 * @param {object} span { start, end, milestone }
 * @return {string} The day or days of a bar
 */
function spanText(span) {
	if (!span) {
		return tbt('No dates')
	}
	const start = span.start.format('L')
	return span.milestone ? start : start + ' – ' + span.end.format('L')
}

export const timelineKeysMixin = {
	data() {
		return {
			// The row that has the tab stop
			focusKey: null,
			// Change by keyboard that is not sent yet
			pendingKeys: null,
			announcement: '',
		}
	},
	computed: {
		tabKey() {
			const rows = this.rows
			const row = rows.find(row => row.key === this.focusKey)
				|| rows.find(row => !row.group && row.task.uri === this.$route.params.taskId)
				|| rows[0]
			return row?.key
		},
	},
	beforeUpdate() {
		// Sorting by date moves rows in the page, which takes the focus away
		this.refocusKey = document.activeElement?.dataset?.tbRow ?? null
	},
	updated() {
		if (this.refocusKey !== null && document.activeElement === document.body) {
			this.rowElement(this.refocusKey)?.focus({ preventScroll: true })
		}
	},
	beforeUnmount() {
		this.flushKeys()
	},
	methods: {
		rowElement(key) {
			return [...this.$el.querySelectorAll('[data-tb-row]')].find(element => element.dataset.tbRow === key)
		},
		/**
		 * @param {object} row The row
		 * @return {string} What a screen reader says for it
		 */
		rowLabel(row) {
			if (row.group) {
				return [row.label, tbt('{count} tasks', { count: row.count }), row.expanded ? tbt('Expanded') : tbt('Collapsed')].join(', ')
			}
			const parts = [row.task.summary, spanText(row.span)]
			if (row.waiting) {
				parts.push(tbt('Waiting'))
			}
			if (row.followUp) {
				parts.push(tbt(row.followUpDue ? 'Follow-up reached {date}' : 'Follow-up on {date}', { date: row.followUp.format('L') }))
			}
			if (row.task.closed) {
				parts.push(tbt('Completed'))
			}
			if (row.depth) {
				parts.push(tbt('Subtask'))
			}
			if (row.hasChildren) {
				parts.push(row.expanded ? tbt('Expanded') : tbt('Collapsed'))
			}
			return parts.join(', ')
		},
		/**
		 * @param {object} row The row that got the focus
		 * @param {FocusEvent} event The event
		 */
		onRowFocus(row, event) {
			if (this.pendingKeys && this.pendingKeys.rowKey !== row.key) {
				this.flushKeys()
			}
			this.focusKey = row.key
			// Not after a click: the view would jump under the pointer
			if (event.target.matches(':focus-visible')) {
				this.showRow(row)
			}
		},
		/**
		 * Scrolls sideways until the bar of the row can be seen
		 *
		 * @param {object} row The row
		 */
		showRow(row) {
			const scroller = this.$refs.scroller
			if (!scroller || row.group || !row.span) {
				return
			}
			const { left } = this.barBox(row)
			const visible = scroller.clientWidth - this.leftWidth
			if (visible > 0 && (left < scroller.scrollLeft || left > scroller.scrollLeft + visible - this.dayWidth)) {
				scroller.scrollLeft = Math.max(0, left - 2 * this.dayWidth)
			}
		},
		/**
		 * Handles the keys of a row
		 *
		 * @param {object} row The row with the focus
		 * @param {KeyboardEvent} event The key
		 */
		onRowKey(row, event) {
			// Buttons inside the row keep their keys
			if (event.target !== event.currentTarget) {
				return
			}
			const action = timelineKey(event)
			if (!action || (action.type === 'cancel' && !this.pendingKeys)) {
				return
			}
			event.preventDefault()
			event.stopPropagation()
			switch (action.type) {
			case 'focus': return this.focusRow(row, action.to)
			case 'open':
				this.flushKeys()
				return row.group ? this.toggleGroup(row) : this.openTask(row.task)
			case 'expand':
				if ((row.group || (row.hasChildren && !this.filtering)) && row.expanded !== action.expanded) {
					row.group ? this.toggleGroup(row) : this.toggleRow(row.task)
				}
				return
			case 'cancel':
				this.stopDrag()
				this.announcement = tbt('Change discarded')
				return
			case 'shift': return !row.group && this.shiftByKey(row, action.edge, action.days)
			}
		},
		focusRow(row, to) {
			const last = this.rows.length - 1
			const index = this.rows.findIndex(other => other.key === row.key)
			const next = { first: 0, last, next: Math.min(index + 1, last), previous: Math.max(index - 1, 0) }[to]
			const element = this.rowElement(this.rows[next].key)
			element?.focus()
			element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
		},
		shiftByKey(row, edge, step) {
			// The same rules as the handles of a bar
			const allowed = row.editable && (edge === 'move' || (!row.span.milestone && !row.span.derived))
			if (!allowed) {
				this.announcement = tbt('The dates of this task cannot be changed here.')
				return
			}
			if (this.pendingKeys && (this.pendingKeys.rowKey !== row.key || this.pendingKeys.edge !== edge)) {
				this.flushKeys()
				// The task has its new dates now, the row of the event still the old ones
				row = this.rows.find(other => other.key === row.key) || row
			}
			const pending = this.pendingKeys
			const span = pending?.span || row.span
			const days = clampDays(span, edge, (pending?.days || 0) + step)
			clearTimeout(this.keyTimer)
			this.pendingKeys = { rowKey: row.key, edge, days, span }
			// Shown like a drag; nothing is sent until the keys rest
			this.drag = { key: row.task.key, task: row.task, edge, dx: days * this.dayWidth, moved: true, keys: this.movedKeys(row.task, edge), keyboard: true }
			const start = span.start.clone().add(edge === 'end' ? 0 : days, 'days')
			const end = span.end.clone().add(edge === 'start' ? 0 : days, 'days')
			this.announcement = row.task.summary + ', ' + spanText({ start, end, milestone: span.milestone })
			this.keyTimer = setTimeout(this.flushKeys, KEY_DELAY)
			window.addEventListener('beforeunload', this.onUnload)
		},
		/** Sends a change made by keyboard, as the end of a drag does */
		async flushKeys() {
			const pending = this.pendingKeys
			if (!pending) {
				return
			}
			if (!pending.days) {
				this.stopDrag()
				return
			}
			const text = this.announcement
			const { task } = this.drag
			// A save that fails on the server does not throw (updateTask), it marks the task
			if (await this.onDragEnd() && !['error', 'conflict'].includes(task.syncStatus?.status)) {
				// Not over the announcement of a newer change
				if (!this.pendingKeys) {
					this.announcement = tbt('Saved: {change}', { change: text })
				}
			} else {
				this.announcement = tbt('The dates could not be changed.')
			}
		},
		/** Forgets a change that is not sent */
		dropKeys() {
			clearTimeout(this.keyTimer)
			this.pendingKeys = null
			window.removeEventListener('beforeunload', this.onUnload)
		},
		onUnload(event) {
			this.flushKeys()
			event.preventDefault()
		},
	},
}
