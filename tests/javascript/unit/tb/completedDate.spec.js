/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import TaskBody from '../../../../src/components/TaskBody.vue'

import moment from '@nextcloud/moment'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@nextcloud/l10n', async (original) => ({
	...await original(),
	translate: (app, text) => text === '[Completed] L' ? '[Erledigt] L' : text,
}))

describe('completion date in the list', () => {
	it('is translated for dates further back', () => {
		const task = { allDay: true, completed: true, completedDateMoment: moment('2020-01-02') }
		expect(TaskBody.computed.dueDateShort.call({ task })).toBe('Erledigt ' + moment('2020-01-02').format('L'))
	})
})
