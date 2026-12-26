<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Table view (like the grid of Planner): one row per task, columns can be shown,
hidden and moved (drag the header), a click on a header sorts. Status, priority,
person and due date can be changed directly in the cell.
-->
<template>
	<div class="tb-table-view">
		<div ref="scroller" class="tb-table" :style="{ maxHeight }">
			<table class="tb-table__table" :aria-label="tbt('Tasks')">
				<thead>
					<tr ref="headRow" class="tb-table__head">
						<th v-for="column in columns"
							:key="column.key"
							:class="['tb-table__th', 'tb-table__th--' + column.key, { 'tb-table__th--fixed': column.fixed, 'tb-table__th--sorted': isSorted(column) }]"
							:aria-sort="ariaSort(column)"
							scope="col">
							<button v-if="column.sort"
								type="button"
								class="tb-table__sort"
								:title="tbt('Sort by {column}', { column: tbt(column.label) })"
								@click="sortBy(column)">
								<span>{{ tbt(column.label) }}</span>
								<MenuDown v-if="isSorted(column) && sortDirection" :size="18" />
								<MenuUp v-else-if="isSorted(column)" :size="18" />
							</button>
							<span v-else class="tb-table__sort tb-table__sort--plain">{{ tbt(column.label) }}</span>
						</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="{ task, depth, hasChildren, expanded, context } in rows"
						:key="task.key"
						:data-task-key="task.key"
						:data-depth="depth"
						class="tb-table__row"
						:class="{
							'tb-table__row--active': task.uri === $route.params.taskId,
							'tb-table__row--selected': $store.getters.isTbSelected(task.key),
							'tb-table__row--closed': task.closed,
							'tb-table__row--context': context,
							'tb-table__row--sub': depth > 0,
						}"
						@click="onRowClick(task, $event)">
						<td v-for="column in columns"
							:key="column.key"
							:class="['tb-table__td', 'tb-table__td--' + column.key]">
							<!-- Task -->
							<div v-if="column.key === 'summary'" class="tb-table__summary">
								<!-- Tree: indentation per level and the arrow for the subtasks -->
								<span v-if="tree"
									class="tb-table__tree"
									:style="{ width: (depth * 20 + 24) + 'px' }">
									<button v-if="hasChildren"
										type="button"
										class="tb-table__expand no-nav"
										:class="{ 'tb-table__expand--open': expanded }"
										:disabled="filtering"
										:aria-expanded="expanded ? 'true' : 'false'"
										:aria-label="expanded ? tbt('Hide subtasks') : tbt('Show subtasks')"
										:title="(expanded ? tbt('Hide subtasks') : tbt('Show subtasks')) + ' (' + Object.keys(task.subTasks).length + ')'"
										@click.stop="toggleRow(task)">
										<ChevronRight :size="18" />
									</button>
								</span>
								<TaskCheckbox class="tb-table__check no-nav"
									:completed="task.completed"
									:cancelled="task.status === 'CANCELLED'"
									:read-only="isReadOnly(task)"
									:priority-class="priorityClass(task)"
									@click.stop
									@toggle-completed="toggleCompleted(task)" />
								<!-- A click on the name changes it right here -->
								<TbTitleField v-if="renaming && renaming.key === task.key"
									class="tb-table__title-field"
									:value="task.summary"
									:selection="renaming.selection"
									@save="rename(task, $event)"
									@cancel="renaming = null" />
								<span v-else
									class="tb-table__title"
									:class="{ 'tb-table__title--editable': !isReadOnly(task) }"
									:title="task.summary"
									@click="clickTitle(task, $event)">{{ task.summary }}</span>
								<TbDependencyBadge :task="task" />
							</div>
							<!-- Person -->
							<button v-else-if="column.key === 'assignee'"
								type="button"
								class="tb-table__cell-button"
								:disabled="isReadOnly(task)"
								:aria-label="tbt('Assigned to') + ': ' + (peopleLabel(assignees(task)) || tbt('Not assigned'))"
								@click.stop="openMenu('assignee', task, $event)">
								<TbAvatars v-if="assignees(task).length"
									data-tb-preview="assignee"
									:people="assignees(task)"
									:size="24"
									:show-name="true" />
								<span v-else class="tb-table__empty">–</span>
							</button>
							<!-- Start -->
							<span v-else-if="column.key === 'start'" class="tb-table__date">
								{{ formatDate(task.startMoment) }}
							</span>
							<!-- Follow-up: opens the dialog for a new date -->
							<button v-else-if="column.key === 'followUp'"
								type="button"
								class="tb-table__cell-button"
								:disabled="isReadOnly(task) || task.closed"
								:aria-label="tbt('Follow-up') + ': ' + (followUpText(task) || '–')"
								@click.stop="pendingWait = task">
								<span v-if="followUpText(task)"
									class="tb-table__date tb-table__date--waiting"
									data-tb-preview="followUp"
									:class="{ 'tb-table__date--overdue': isFollowUp(task) }">
									<BellAlertOutline v-if="isFollowUp(task)" :size="14" />
									<TimerSandEmpty v-else :size="14" />
									{{ followUpText(task) }}
								</span>
								<span v-else class="tb-table__empty">–</span>
							</button>
							<!-- Due -->
							<button v-else-if="column.key === 'due'"
								type="button"
								class="tb-table__cell-button"
								:disabled="isReadOnly(task)"
								:aria-label="tbt('Due') + ': ' + (formatDate(task.dueMoment) || '–')"
								@click.stop="openMenu('due', task, $event)">
								<span class="tb-table__date"
									:class="{ 'tb-table__date--overdue': isOverdue(task) }"
									:data-tb-preview="task.due ? 'dates' : null">
									{{ formatDate(task.dueMoment) || '–' }}
								</span>
							</button>
							<!-- List -->
							<span v-else-if="column.key === 'calendar'" class="tb-table__list">
								<span class="tb-table__dot" :style="{ 'background-color': task.calendar.color }" />
								<span class="tb-table__ellipsis">{{ task.calendar.displayName }}</span>
							</span>
							<!-- Main task -->
							<span v-else-if="column.key === 'parent'" class="tb-table__ellipsis tb-table__muted" :title="parent(task)?.summary">
								{{ parent(task)?.summary || '–' }}
							</span>
							<!-- Status -->
							<button v-else-if="column.key === 'status'"
								type="button"
								class="tb-table__cell-button"
								:disabled="isReadOnly(task)"
								:aria-label="tbt('Status') + ': ' + statusLabel(task)"
								@click.stop="openMenu('status', task, $event)">
								<span class="tb-table__status" :class="'tb-table__status--' + stateOf(task)">
									<component :is="statusIcon(task)" :size="16" />
									{{ statusLabel(task) }}
								</span>
								<TbFailedBadge :task="task" />
							</button>
							<!-- Priority -->
							<button v-else-if="column.key === 'priority'"
								type="button"
								class="tb-table__cell-button"
								:disabled="isReadOnly(task)"
								:aria-label="tbt('Priority') + ': ' + priorityLabel(task)"
								@click.stop="openMenu('priority', task, $event)">
								<span v-if="priorityOf(task) === 'none'" class="tb-table__empty">–</span>
								<span v-else class="tb-table__priority" :class="'tb-table__priority--' + priorityOf(task)">
									<span class="tb-table__dot" />
									{{ priorityLabel(task) }}
								</span>
							</button>
							<!-- Tags -->
							<span v-else-if="column.key === 'tags'" class="tb-table__tags">
								<span v-for="tag in visibleTags(task)" :key="tag" class="tb-chip">{{ tag }}</span>
								<span v-if="task.tags.length > 3" class="tb-table__muted">+{{ task.tags.length - 3 }}</span>
							</span>
							<!-- Progress -->
							<span v-else-if="column.key === 'progress'" class="tb-table__progress" data-tb-preview="progress">
								<span class="tb-table__bar"><span :style="{ width: (task.completed ? 100 : task.complete) + '%' }" /></span>
								<span class="tb-table__muted">{{ task.completed ? 100 : task.complete }} %</span>
							</span>
							<!-- Overview -->
							<span v-else-if="column.key === 'overview'" class="tb-table__overview">
								<NoteTextOutline v-if="task.note"
									:size="16"
									data-tb-preview="notes"
									:title="tbHoverOn ? null : tbt('Has notes')" />
								<BellOutline v-if="task.alarms && task.alarms.length"
									:size="16"
									data-tb-preview="alarms"
									:title="tbHoverOn ? null : tbt('Has reminders')" />
								<span v-if="subtaskCount(task).total"
									class="tb-table__subcount"
									data-tb-preview="subtasks"
									:title="tbHoverOn ? null : tbt('Subtasks done')">
									<CheckboxMarkedOutline :size="16" />
									{{ subtaskCount(task).done }}/{{ subtaskCount(task).total }}
								</span>
								<TbCommentBadge :task="task" @open="openTaskComments(task)" />
							</span>
							<!-- Last comment -->
							<div v-else-if="column.key === 'lastComment'" class="tb-table__last-comment">
								<TbCommentLine v-if="task._tbComments && task._tbComments.length" :task="task" />
								<span v-else class="tb-table__empty">–</span>
							</div>
							<!-- Created / modified -->
							<span v-else-if="column.key === 'created'" class="tb-table__date">{{ formatDate(task.createdMoment) }}</span>
							<span v-else-if="column.key === 'modified'" class="tb-table__date">{{ formatDate(task.modifiedMoment) }}</span>
						</td>
					</tr>
				</tbody>
			</table>
			<p v-if="!rows.length" class="tb-table__empty-state">
				{{ tbt('No tasks') }}
			</p>
		</div>
		<TbTableMenu v-if="menu"
			:anchor="menu.anchor"
			:items="menuItems"
			:title="menuTitle"
			:loading="menu.type === 'assignee' && peopleLoading"
			@select="onMenuSelect"
			@close="menu = null">
			<label v-if="menu.type === 'due'" class="tb-table__date-pick">
				<span>{{ tbt('Pick a date') }}</span>
				<TbDateInput :key="menu.task.key"
					ref="dateInput"
					:value="isoDate(menu.task.dueMoment)"
					:context="menu.task"
					@commit="pickDate"
					@cancel="closeDateMenu" />
			</label>
		</TbTableMenu>
		<TbWaitDialog v-if="pendingWait"
			:task="pendingWait"
			@confirm="confirmWait"
			@cancel="pendingWait = null" />
	</div>
</template>

<script>
import TaskCheckbox from '../../components/TaskCheckbox.vue'
import { parentTask } from '../board.js'
import { boardColumn, followUpDate, followUpState, isFollowUpDue } from '../waiting.js'
import { dueChoices, isOverdue, shortDate } from '../dates.js'
import { openPathKeys, tableSubtaskFilter } from '../fold.js'
import { hoverTitleMixin } from '../hover.js'
import { tbt } from '../l10n.js'
import { priorityChoices, priorityClass, priorityGroup, priorityName } from '../priority.js'
import { subtaskCount } from '../progress.js'
import { sort as tbSort } from '../sort.js'
import { assigneesOf, isAssignedTo, peopleLabel } from '../assignee.js'
import { isTaskReadOnly } from '../store/board.js'
import { handleSelectClick } from '../store/selection.js'
import { STATUS, statusChoices, statusLabel } from '../status.js'
import { openComments } from '../route.js'
import { offsetAtPoint } from '../title.js'
import { moveColumn, normalizeColumns, shownColumns, storableColumns, treeRows } from '../table.js'
import { scrollerHeightMixin, viewMixin } from '../view.js'
import TbAvatars from './TbAvatars.vue'
import TbCommentBadge from './TbCommentBadge.vue'
import TbCommentLine from './TbCommentLine.vue'
import TbDependencyBadge from './TbDependencyBadge.vue'
import TbFailedBadge from './TbFailedBadge.vue'
import TbDateInput from './TbDateInput.vue'
import TbTableMenu from './TbTableMenu.vue'
import TbTitleField from './TbTitleField.vue'
import TbWaitDialog from './TbWaitDialog.vue'

import { showError } from '@nextcloud/dialogs'
import { subscribe, unsubscribe } from '@nextcloud/event-bus'
import moment from '@nextcloud/moment'

import AccountOffOutline from 'vue-material-design-icons/AccountOffOutline.vue'
import BellAlertOutline from 'vue-material-design-icons/BellAlertOutline.vue'
import BellOutline from 'vue-material-design-icons/BellOutline.vue'
import CalendarRemoveOutline from 'vue-material-design-icons/CalendarRemoveOutline.vue'
import CalendarToday from 'vue-material-design-icons/CalendarToday.vue'
import CheckboxMarkedOutline from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import ChevronRight from 'vue-material-design-icons/ChevronRight.vue'
import MenuDown from 'vue-material-design-icons/MenuDown.vue'
import MenuUp from 'vue-material-design-icons/MenuUp.vue'
import NoteTextOutline from 'vue-material-design-icons/NoteTextOutline.vue'
import TimerSandEmpty from 'vue-material-design-icons/TimerSandEmpty.vue'

import SortableJS from 'sortablejs'

export default {
	name: 'TbTable',
	components: {
		BellAlertOutline,
		BellOutline,
		CheckboxMarkedOutline,
		ChevronRight,
		MenuDown,
		MenuUp,
		NoteTextOutline,
		TbAvatars,
		TbCommentBadge,
		TbCommentLine,
		TbDateInput,
		TbTableMenu,
		TbWaitDialog,
		TaskCheckbox,
		TbDependencyBadge,
		TbFailedBadge,
		TbTitleField,
		TimerSandEmpty,
	},
	mixins: [viewMixin, scrollerHeightMixin(16), hoverTitleMixin],
	data() {
		return {
			menu: null,
			pendingWait: null,
			// The name being changed in its row ({ key, selection })
			renaming: null,
			// Rows closed again with the arrow while they are open for now (task.key => true)
			keepClosed: {},
		}
	},
	computed: {
		allColumns() {
			return normalizeColumns(this.$store.getters.tbPrefs.tableColumns)
		},
		columns() {
			return shownColumns(this.allColumns, !this.collectionId)
		},
		/**
		 * Main tasks with their subtasks below them (rows "Main tasks")
		 *
		 * @return {boolean}
		 */
		tree() {
			return this.view.cards !== 'all'
		},
		/**
		 * The task open in the sidebar and the tasks above it: closed ones are open for now
		 *
		 * @return {Set<string>} Their keys
		 */
		openPath() {
			return openPathKeys(this.$route.params.taskId ? this.$store.getters.getTaskByRoute(this.$route) : null)
		},
		rows() {
			const tasks = this.viewTasks(this.view.cards)
			const order = list => tbSort(list, this.sortOrder, this.sortDirection)
			if (!this.tree) {
				return order(tasks).map(task => ({ task, depth: 0, hasChildren: false, expanded: false, context: false }))
			}
			return treeRows(order(tasks), {
				isExpanded: task => this.$store.getters.isTbTableExpanded(task.key) || this.isOpenForNow(task),
				include: tableSubtaskFilter(this.collectionId, this.showClosed),
				order,
				matches: this.filtering ? task => task.matches(this.searchQuery, this.filter) : null,
			})
		},
		people() {
			return this.menu?.type === 'assignee' ? this.$store.getters.tbAssigneesFor(this.menu.task.calendar.id) : []
		},
		peopleLoading() {
			const id = this.menu?.task?.calendar?.id
			return !!id && !!this.$store.state.tbAssignment.assignees[id]?.loading
		},
		menuTitle() {
			return {
				status: tbt('Status'),
				priority: tbt('Priority'),
				assignee: tbt('Assigned to'),
				due: tbt('Due'),
			}[this.menu?.type] || ''
		},
		menuItems() {
			const task = this.menu?.task
			if (!task) {
				return []
			}
			switch (this.menu.type) {
			case 'status': {
				const current = boardColumn(task, this.now)
				return statusChoices().map(({ column, label, icon }) => ({ value: column, label, icon, checked: column === current }))
			}
			case 'priority': {
				const current = priorityGroup(task)
				return priorityChoices().map(choice => ({ ...choice, checked: choice.group === current }))
			}
			case 'assignee': {
				const items = this.people.map(person => ({ value: person.uid, label: person.displayName, person, checked: isAssignedTo(task, person.uid) }))
				items.push({ value: '', label: tbt('Remove assignment'), icon: AccountOffOutline, checked: false })
				return items
			}
			case 'due':
				return dueChoices().map(({ days, label }) => ({ value: days, label, icon: days === null ? CalendarRemoveOutline : CalendarToday }))
			}
			return []
		},
	},
	watch: {
		columns() {
			this.$nextTick(this.setupSortable)
		},
		'$route.params.taskId'() {
			this.keepClosed = {}
		},
	},
	mounted() {
		this.setupSortable()
		subscribe('tb:rename-task', this.onRenameRequest)
	},
	beforeUnmount() {
		unsubscribe('tb:rename-task', this.onRenameRequest)
		this.sortable?.destroy()
	},
	methods: {
		tbt,
		/**
		 * Opens a task in the sidebar at its comments
		 *
		 * @param {object} task The task
		 */
		openTaskComments(task) {
			openComments(this, task)
		},
		/**
		 * Open only because the task or one below it is open in the sidebar
		 *
		 * @param {object} task The task
		 * @return {boolean}
		 */
		isOpenForNow(task) {
			return this.openPath.has(task.key) && !this.keepClosed[task.key]
		},
		toggleRow(task) {
			if (this.isOpenForNow(task) && !this.$store.getters.isTbTableExpanded(task.key)) {
				// Close it again, it stays closed
				this.keepClosed = { ...this.keepClosed, [task.key]: true }
				return
			}
			if (this.keepClosed[task.key]) {
				this.keepClosed = Object.fromEntries(Object.entries(this.keepClosed).filter(([key]) => key !== task.key))
			}
			this.$store.commit('setTbTableExpanded', { keys: [task.key] })
		},
		stateOf(task) {
			return boardColumn(task, this.now)
		},
		statusLabel(task) {
			return statusLabel(this.stateOf(task))
		},
		statusIcon(task) {
			return STATUS[this.stateOf(task)].icon
		},
		priorityOf(task) {
			return priorityGroup(task)
		},
		priorityLabel(task) {
			return priorityName(priorityGroup(task))
		},
		priorityClass,
		peopleLabel,
		assignees(task) {
			return assigneesOf(task)
		},
		parent(task) {
			return parentTask(task)
		},
		isReadOnly(task) {
			return isTaskReadOnly(task)
		},
		isOverdue(task) {
			return isOverdue(task, this.now)
		},
		isFollowUp(task) {
			return isFollowUpDue(task, this.now)
		},
		/**
		 * @param {object} task The task
		 * @return {string} The follow-up date of a waiting task, '?' without a date, '' if it does not wait
		 */
		followUpText(task) {
			if (task.closed) {
				return ''
			}
			const state = followUpState(task, this.now)
			if (!state) {
				return ''
			}
			return state === 'noDate' ? '?' : this.formatDate(followUpDate(task, this.now))
		},
		visibleTags(task) {
			return [...task.tags].sort((a, b) => a.localeCompare(b)).slice(0, 3)
		},
		subtaskCount(task) {
			return subtaskCount(task)
		},
		formatDate(value) {
			return shortDate(value, true)
		},
		isoDate(value) {
			return value && value.isValid() ? value.format('YYYY-MM-DD') : ''
		},
		isSorted(column) {
			return !!column.sort && column.sort === this.sortOrder
		},
		ariaSort(column) {
			if (!this.isSorted(column)) {
				return 'none'
			}
			return this.sortDirection ? 'descending' : 'ascending'
		},
		sortBy(column) {
			const direction = this.sortOrder === column.sort ? !this.sortDirection : false
			this.$store.dispatch('setTbView', { key: this.viewKey, patch: { sortOrder: column.sort, sortDirection: direction } })
		},
		/** Columns can be moved by dragging the header (not the task name) */
		setupSortable() {
			this.sortable?.destroy()
			const row = this.$refs.headRow
			if (!row) {
				return
			}
			this.sortable = SortableJS.create(row, {
				animation: 150,
				filter: '.tb-table__th--fixed',
				preventOnFilter: false,
				onMove: (event) => !event.related.classList.contains('tb-table__th--fixed'),
				onEnd: (event) => {
					const { item, from, oldIndex, newIndex } = event
					// Put the header back, Vue renders the new order
					from.removeChild(item)
					from.insertBefore(item, from.children[oldIndex] || null)
					if (oldIndex === newIndex) {
						return
					}
					const keys = this.columns.map(column => column.key)
					const fromIndex = this.allColumns.findIndex(column => column.key === keys[oldIndex])
					const toIndex = this.allColumns.findIndex(column => column.key === keys[newIndex])
					const moved = moveColumn(this.allColumns, fromIndex, toIndex)
					this.$store.dispatch('setTbPrefs', { tableColumns: storableColumns(moved) })
				},
			})
		},
		/**
		 * A click on the name changes it right here, the caret where it was clicked.
		 * Selecting (Ctrl/Cmd/Shift, selection mode) and read-only tasks work as before.
		 *
		 * @param {object} task The task
		 * @param {MouseEvent} event The click
		 */
		clickTitle(task, event) {
			if (isTaskReadOnly(task) || event.ctrlKey || event.metaKey || event.shiftKey || this.$store.state.tbSelection.mode) {
				return
			}
			event.stopPropagation()
			const offset = offsetAtPoint(event.currentTarget, event.clientX, event.clientY)
			this.renaming = { key: task.key, selection: offset === null ? null : [offset, offset] }
		},
		/**
		 * F2 (see TbShortcuts): the row of the task, if it is shown here
		 *
		 * @param {object} request { key, handled }
		 */
		onRenameRequest(request) {
			const task = request.handled ? null : this.rows.find(row => row.task.key === request.key)?.task
			if (!task || isTaskReadOnly(task)) {
				return
			}
			request.handled = true
			this.renaming = { key: task.key, selection: [0, task.summary.length] }
		},
		async rename(task, summary) {
			this.renaming = null
			try {
				await this.$store.dispatch('setSummary', { task, summary })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
		onRowClick(task, $event) {
			if (handleSelectClick(this.$store, task, $event)) {
				return
			}
			if ($event.target.closest('button, input, a, .no-nav')) {
				return
			}
			this.openTask(task)
		},
		async toggleCompleted(task) {
			try {
				await this.$store.dispatch('toggleCompleted', task)
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
		openMenu(type, task, $event) {
			if (isTaskReadOnly(task)) {
				return
			}
			const anchor = $event.currentTarget
			if (this.menu && this.menu.anchor === anchor) {
				this.menu = null
				return
			}
			this.menu = { type, task, anchor }
			if (type === 'assignee') {
				this.$store.dispatch('loadTbAssignees', { calendar: task.calendar })
			}
		},
		closeDateMenu() {
			const anchor = this.menu?.anchor
			this.menu = null
			anchor?.focus?.()
		},
		async onMenuSelect(value) {
			// A choice from the list wins over a half typed date
			this.$refs.dateInput?.discard()
			const { type, task } = this.menu
			// Read the persons before the menu closes (they depend on it)
			const people = this.people
			this.menu = null
			try {
				switch (type) {
				case 'status':
					if (value === 'waiting') {
						this.pendingWait = task
						return
					}
					await this.$store.dispatch('moveTaskToBoardColumn', { task, column: value })
					break
				case 'priority':
					await this.$store.dispatch('setPriority', { task, priority: value })
					break
				case 'assignee': {
					// Choosing a person adds or removes that person
					const current = assigneesOf(task)
					const person = people.find(entry => entry.uid === value)
					await this.$store.dispatch('setTbAssignees', {
						task,
						people: !person
							? []
							: isAssignedTo(task, value) ? current.filter(entry => entry.uid !== value) : [...current, person],
					})
					break
				}
				case 'due':
					await this.$store.dispatch('setDue', {
						task,
						due: value === null ? null : moment().add(value, 'days').startOf('day'),
						allDay: true,
					})
					break
				}
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
		async pickDate(value, task) {
			// The field may report while the menu is already closing or open for another task
			if (this.menu?.task === task) {
				this.menu = null
			}
			try {
				await this.$store.dispatch('setDue', { task, due: moment(value, 'YYYY-MM-DD').startOf('day'), allDay: true })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
		async confirmWait(date) {
			const task = this.pendingWait
			this.pendingWait = null
			try {
				await this.$store.dispatch('moveTaskToBoardColumn', { task, column: 'waiting', waitUntil: date })
			} catch (error) {
				console.error(error)
				showError(tbt('Could not change the task.'))
			}
		},
	},
}
</script>

<style lang="scss" scoped>
.tb-table-view {
	padding: calc(2 * var(--default-grid-baseline)) calc(3 * var(--default-grid-baseline)) calc(3 * var(--default-grid-baseline));
}

.tb-table {
	overflow: auto;
	border: 1px solid var(--color-border);
	border-radius: 12px;
	background-color: var(--tb-card-bg, var(--color-main-background));

	&__table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 14px;
	}

	&__th {
		position: sticky;
		top: 0;
		z-index: 2;
		height: 40px;
		padding: 0 6px;
		border-bottom: 1px solid var(--color-border);
		background-color: var(--tb-card-bg, var(--color-main-background));
		color: var(--color-text-maxcontrast);
		font-size: 13px;
		font-weight: 600;
		text-align: start;
		white-space: nowrap;
		cursor: grab;
		user-select: none;

		&--fixed {
			left: 0;
			z-index: 3;
			cursor: default;
		}

		&--sorted {
			color: var(--color-main-text);
		}

		&.sortable-ghost {
			opacity: .4;
		}
	}

	&__sort {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		min-height: 32px;
		margin: 0;
		padding: 0 6px;
		border: none;
		border-radius: var(--border-radius, 8px);
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;

		&:hover,
		&:focus-visible {
			background-color: var(--color-background-hover);
		}

		&--plain {
			cursor: inherit;

			&:hover {
				background: transparent;
			}
		}
	}

	&__row {
		cursor: pointer;

		td {
			border-bottom: 1px solid var(--color-border);
		}

		&:last-child td {
			border-bottom: none;
		}

		&:hover td {
			background-color: var(--color-background-hover);
		}

		&--active td,
		&--active:hover td {
			background-color: color-mix(in srgb, var(--color-primary-element) 10%, var(--tb-card-bg, var(--color-main-background)));
		}

		&--selected td,
		&--selected:hover td {
			background-color: var(--tb-selected, color-mix(in srgb, var(--color-primary-element) 13%, var(--color-main-background)));
		}

		// Keyboard focus (J/K): tint and a bar at the start (an outline would hide behind the sticky first cell)
		&:focus-visible {
			outline: none;

			td {
				background-color: color-mix(in srgb, var(--color-primary-element) 8%, var(--tb-card-bg, var(--color-main-background)));
			}

			td:first-child {
				box-shadow: inset 3px 0 0 var(--color-primary-element);
			}
		}

		&--closed .tb-table__title {
			color: var(--color-text-maxcontrast);
			text-decoration: line-through;
		}

		// Shown only because a subtask matches the search or filter
		&--context .tb-table__title {
			color: var(--color-text-maxcontrast);
		}

		&--sub .tb-table__title {
			font-weight: normal;
		}
	}

	&__tree {
		display: flex;
		flex: 0 0 auto;
		justify-content: flex-end;
	}

	&__expand {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 28px;
		min-height: 0;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 6px;
		background: transparent;
		color: var(--color-text-maxcontrast);
		cursor: pointer;

		&:hover:not(:disabled),
		&:focus-visible {
			background-color: var(--color-background-hover);
			color: var(--color-main-text);
		}

		&:disabled {
			cursor: default;
			opacity: .6;
		}

		:deep(.material-design-icon) {
			transition: transform 120ms ease;
		}

		&--open :deep(.material-design-icon) {
			transform: rotate(90deg);
		}
	}

	&__td {
		height: 40px;
		padding: 0 6px;
		background-color: var(--tb-card-bg, var(--color-main-background));
		white-space: nowrap;
		vertical-align: middle;

		&--summary {
			position: sticky;
			left: 0;
			z-index: 1;
			min-width: 240px;
			max-width: 440px;

			@media only screen and (max-width: 600px) {
				min-width: 232px;
				max-width: 232px;
			}
		}

		&--tags {
			max-width: 260px;
		}

		&--calendar,
		&--parent {
			max-width: 220px;
		}
	}

	&__summary {
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
	}

	&__check {
		flex: 0 0 auto;
	}

	&__title {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-weight: 500;

		&--editable {
			cursor: text;
		}
	}

	&__title-field {
		flex: 1 1 auto;
		min-width: 120px;
		font-weight: 500;
	}

	&__cell-button {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: 32px;
		margin: 0;
		padding: 0 8px;
		border: 1px solid transparent;
		border-radius: var(--border-radius, 8px);
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: normal;
		text-align: start;
		cursor: pointer;

		&:hover:not(:disabled),
		&:focus-visible {
			border-color: var(--color-border-dark);
			background-color: var(--tb-card-bg, var(--color-main-background));
		}

		// Read-only: plain text, not the grey box of a disabled button
		&:disabled {
			cursor: default;
			opacity: 1;
			border-color: transparent;
			background-color: transparent;
		}
	}

	&__empty,
	&__muted {
		color: var(--color-text-maxcontrast);
	}

	&__ellipsis {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	&__date {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 1px 6px;
		border: 1px solid transparent;
		border-radius: 6px;
		font-variant-numeric: tabular-nums;

		&--waiting {
			color: var(--tb-status-waiting);
		}

		&--overdue {
			border-color: var(--tb-prio-high);
			color: var(--tb-prio-high);
		}
	}

	&__list {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}

	&__dot {
		flex: 0 0 auto;
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background-color: currentColor;
	}

	&__status {
		display: inline-flex;
		align-items: center;
		gap: 6px;

		:deep(.material-design-icon) {
			color: var(--tb-status-open);
		}

		&--inProgress :deep(.material-design-icon) {
			color: var(--tb-status-progress);
		}

		&--waiting :deep(.material-design-icon) {
			color: var(--tb-status-waiting);
		}

		&--done :deep(.material-design-icon) {
			color: var(--tb-status-done);
		}

		&--cancelled :deep(.material-design-icon) {
			color: var(--tb-status-cancelled);
		}
	}

	&__priority {
		display: inline-flex;
		align-items: center;
		gap: 6px;

		.tb-table__dot {
			color: var(--color-text-maxcontrast);
		}

		&--high .tb-table__dot {
			color: var(--tb-prio-high);
		}

		&--medium .tb-table__dot {
			color: var(--tb-prio-medium);
		}

		&--low .tb-table__dot {
			color: var(--tb-prio-low);
		}

		&--none {
			color: var(--color-text-maxcontrast);
		}
	}

	&__tags {
		display: flex;
		align-items: center;
		gap: 4px;
		overflow: hidden;
	}

	&__progress {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	&__bar {
		display: inline-block;
		width: 60px;
		height: 6px;
		overflow: hidden;
		border-radius: 3px;
		background-color: var(--color-background-dark);

		span {
			display: block;
			height: 100%;
			background-color: var(--tb-status-progress);
		}
	}

	&__overview {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--color-text-maxcontrast);
	}

	&__last-comment {
		width: 260px;
		max-width: 260px;

		.tb-comment-line {
			margin: 0;
		}
	}

	&__subcount {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}

	&__empty-state {
		padding: 24px;
		color: var(--color-text-maxcontrast);
		text-align: center;
	}

	&__date-pick {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 4px 0 0;
		padding: 6px 8px 4px;
		border-top: 1px solid var(--color-border);
		color: var(--color-text-maxcontrast);
		font-size: 12px;

		input {
			width: 100%;
			margin: 0;
		}
	}
}
</style>
