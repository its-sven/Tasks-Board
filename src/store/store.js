/**
 * Nextcloud - Tasks
 *
 * @author Raimund Schlüßler
 *
 * @copyright 2018 Raimund Schlüßler <raimund.schluessler@mailbox.org>
 *
 * This library is free software; you can redistribute it and/or
 * modify it under the terms of the GNU AFFERO GENERAL PUBLIC LICENSE
 * License as published by the Free Software Foundation; either
 * version 3 of the License, or any later version.
 *
 * This library is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU AFFERO GENERAL PUBLIC LICENSE for more details.
 *
 * You should have received a copy of the GNU Affero General Public
 * License along with this library. If not, see <http://www.gnu.org/licenses/>.
 *
 */
'use strict'

import calendars from './calendars.js'
import collections from './collections.js'
import tasks from './tasks.js'
import settings from './settings.js'
import principals from './principals.js'
import tbBoard, { tbUiPlugin } from '../tb/store/board.js'
import tbAssignment, { tbAssignmentPlugin } from '../tb/store/assignment.js'
import tbComments from '../tb/store/comments.js'
import tbSelection from '../tb/store/selection.js'
import tbTagList from '../tb/store/taglist.js'
import tbTemplates, { tbTemplatesPlugin } from '../tb/store/templates.js'
import { tbProgressPlugin } from '../tb/progress.js'

import { createStore } from 'vuex'

export default createStore({
	modules: {
		calendars,
		collections,
		tasks,
		settings,
		principals,
		tbBoard,
		tbAssignment,
		tbComments,
		tbSelection,
		tbTagList,
		tbTemplates,
	},
	plugins: [tbProgressPlugin, tbAssignmentPlugin, tbUiPlugin, tbTemplatesPlugin],
})
