/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Mixin for the sidebar (AppSidebar.vue): finds the places Tasks Board moves
 * parts of the sidebar to with <Teleport>. NcAppSidebar draws its header again
 * when it opens a task, so they are looked up after every render.
 *
 * - tbTitleHost:  the name row of the header, for the whole title (TbSidebarTitle)
 * - tbFieldsHost: the top of the details tab, for dates, dependencies and
 *                 assignment, so they scroll with the notes instead of
 *                 standing in the fixed header
 */
export const sidebarHostsMixin = {
	data() {
		return {
			tbTitleHost: null,
			tbFieldsHost: null,
		}
	},
	mounted() {
		this.$nextTick(this.tbFindHosts)
	},
	updated() {
		this.tbFindHosts()
	},
	methods: {
		tbFindHosts() {
			const root = this.$el?.querySelector ? this.$el : document
			const title = root.querySelector('.app-sidebar-header__mainname-container') || null
			if (title !== this.tbTitleHost) {
				this.tbTitleHost = title
			}
			const fields = root.querySelector('.tb-sidebar-fields') || null
			if (fields !== this.tbFieldsHost) {
				this.tbFieldsHost = fields
			}
		},
	},
}
