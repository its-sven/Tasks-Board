<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\AssignmentService;
use PHPUnit\Framework\TestCase;

class AssignmentServiceTest extends TestCase {
	public function testParseShares(): void {
		$shares = AssignmentService::parseShares([
			['principaluri' => 'principals/users/anna', 'access' => 2],
			['principaluri' => 'principals/users/max%20m', 'access' => 3],
			['principaluri' => 'principals/groups/team', 'access' => 2],
			['principaluri' => 'principals/users/olaf', 'access' => 5],
			['principaluri' => 'principals/circles/x', 'access' => 2],
		]);
		$this->assertSame(['anna' => true, 'max m' => true], $shares['users']);
		$this->assertSame(['olaf' => true], $shares['unshared']);
		$this->assertSame(['team'], $shares['groups']);
	}

	public function testObjectIdFitsInto64Characters(): void {
		$service = (new \ReflectionClass(AssignmentService::class))->newInstanceWithoutConstructor();
		$this->assertSame('7:abc', $service->objectId(['id' => 7], 'abc'));
		$long = $service->objectId(['id' => 7], str_repeat('x', 80));
		$this->assertSame('7:' . md5(str_repeat('x', 80)), $long);
	}
}
