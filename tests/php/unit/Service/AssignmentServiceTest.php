<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\AssignmentService;
use PHPUnit\Framework\TestCase;
use Sabre\VObject\Reader;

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

	public function testFindsACommentByItsId(): void {
		$vtodo = Reader::read("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\nBEGIN:VTODO\r\nUID:task-1\r\nDTSTAMP:20261207T080000Z\r\n"
			. "COMMENT;X-TASKS-BOARD-ID=c1;X-TASKS-BOARD-AUTHOR=anna:Waiting for\\, the offer\r\n"
			. "COMMENT:Written in another app\r\n"
			. "END:VTODO\r\nEND:VCALENDAR\r\n")->VTODO;
		$this->assertSame(['author' => 'anna', 'text' => 'Waiting for, the offer'], AssignmentService::findComment($vtodo, 'c1'));
		$this->assertNull(AssignmentService::findComment($vtodo, 'c2'));
		$this->assertNull(AssignmentService::findComment($vtodo, ''));
	}

	public function testCommentGoesToAssigneeAndAssignerButNotTheAuthor(): void {
		$this->assertSame(['max', 'olaf'], AssignmentService::commentRecipients(['uid' => 'max', 'assignedBy' => 'olaf'], 'anna'));
		$this->assertSame(['olaf'], AssignmentService::commentRecipients(['uid' => 'anna', 'assignedBy' => 'olaf'], 'anna'));
		$this->assertSame(['max'], AssignmentService::commentRecipients(['uid' => 'max', 'assignedBy' => 'max'], 'anna'));
		$this->assertSame(['max'], AssignmentService::commentRecipients(['uid' => 'max', 'assignedBy' => ''], 'anna'));
		$this->assertSame([], AssignmentService::commentRecipients(null, 'anna'));
	}

	public function testCommentExcerptIsOneShortLine(): void {
		$this->assertSame('First line second line', AssignmentService::commentExcerpt("  First line\n\nsecond   line "));
		$this->assertSame('Parts ordered, see offer delivery', AssignmentService::commentExcerpt("Parts **ordered**, see [offer](https://example.com)\n- [x] delivery"));
		$excerpt = AssignmentService::commentExcerpt(str_repeat('ä', 300));
		$this->assertSame(160, mb_strlen($excerpt));
		$this->assertSame('…', mb_substr($excerpt, -1));
	}
}
