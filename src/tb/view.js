/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Mixins for the views of a list or collection (table, board, timeline).
 */

import { collectBoardTasks, isFiltering } from './board.js'
import { nowMixin } from './now.js'
import { openTask } from './route.js'

import { mapGetters } from 'vuex'

/**
 * What every view has: the lists and collection shown, the stored view
 * settings, search and filter, sorting, whether closed tasks are shown,
 * the tasks to show and opening a task in the sidebar
 */
export const viewMixin = {
	mixins: [nowMixin],
	props: {
		/** Lists to show */
		calendars: {
			type: Array,
			required: true,
		},
		/** Collection id or null for a single list */
		collectionId: {
			type: String,
			default: null,
		},
		/** Key of the stored view settings */
		viewKey: {
			type: String,
			required: true,
		},
	},
	computed: {
		...mapGetters({
			searchQuery: 'searchQuery',
			filter: 'filter',
			sortOrder: 'sortOrder',
			sortDirection: 'sortDirection',
		}),
		view() {
			return this.$store.getters.tbView(this.viewKey)
		},
		showClosed() {
			return this.$store.getters.tbShowClosed
		},
		filtering() {
			return isFiltering(this.searchQuery, this.filter)
		},
	},
	methods: {
		/**
		 * The tasks of the view, without closed ones unless they are shown
		 *
		 * @param {string} cards 'root' (main tasks) or 'all'
		 * @return {Array}
		 */
		viewTasks(cards) {
			const tasks = collectBoardTasks({
				calendars: this.calendars,
				collectionId: this.collectionId,
				cards,
				searchQuery: this.searchQuery,
				filter: this.filter,
			})
			return this.showClosed ? tasks : tasks.filter(task => !task.closed)
		},
		openTask(task) {
			return openTask(this, task, this.collectionId)
		},
	},
}

/**
 * A view that scrolls inside itself (table, timeline): its ref "scroller" gets
 * a maximum height that ends above the bottom of the window
 *
 * @param {number} gap Space below the view in px
 * @return {object} The mixin
 */
export function scrollerHeightMixin(gap) {
	return {
		data() {
			return {
				maxHeight: 'none',
			}
		},
		mounted() {
			this.updateHeight()
			window.addEventListener('resize', this.updateHeight)
		},
		updated() {
			this.updateHeight()
		},
		beforeUnmount() {
			window.removeEventListener('resize', this.updateHeight)
		},
		methods: {
			updateHeight() {
				const scroller = this.$refs.scroller
				if (!scroller) {
					return
				}
				const top = scroller.getBoundingClientRect().top
				const value = Math.max(240, window.innerHeight - Math.max(top, 0) - gap) + 'px'
				if (value !== this.maxHeight) {
					this.maxHeight = value
				}
			},
		},
	}
}
