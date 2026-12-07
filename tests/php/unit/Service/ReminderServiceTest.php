<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\ReminderService;
use PHPUnit\Framework\TestCase;

class ReminderServiceTest extends TestCase {
	public function testRunStartsFromTheBeginningWithoutCursor(): void {
		$this->assertSame([[0, null]], ReminderService::passes(0));
	}

	public function testRunGoesOnFromTheCursorAndComesRound(): void {
		// From the task after 4711 to the last one, then from the first one up to 4711
		$this->assertSame([[4711, null], [0, 4711]], ReminderService::passes(4711));
	}
}
