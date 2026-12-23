/**
 * SPDX-FileCopyrightText: 2026 Tasks Board contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const language = vi.hoisted(() => ({ value: 'en' }))
vi.mock('@nextcloud/l10n', () => ({ getLanguage: () => language.value }))

const { tbt } = await import('../../../../src/tb/l10n.js')

describe('tbt', () => {
	beforeEach(() => {
		language.value = 'en'
	})

	it('translates to French, also for regional variants, and fills in the placeholders', () => {
		language.value = 'fr'
		expect(tbt('Waits for')).toBe('Bloquée par')
		expect(tbt('{done} of {total} subtasks done', { done: 2, total: 3 })).toBe('2 sous-tâches terminées sur 3')
		language.value = 'fr_CA'
		expect(tbt('Board')).toBe('Kanban')
	})

	it('falls back to the English text', () => {
		language.value = 'xx'
		expect(tbt('Waits for')).toBe('Waits for')
	})
})
