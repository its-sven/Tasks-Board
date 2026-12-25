<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\ReminderInfo;
use PHPUnit\Framework\TestCase;

class ReminderInfoTest extends TestCase {
	private const BERLIN = "BEGIN:VTIMEZONE\r\nTZID:Europe/Berlin\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nTZNAME:CEST\r\nDTSTART:19700329T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nTZNAME:CET\r\nDTSTART:19701025T030000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\n";

	private function ics(string $props, string $timezone = ''): string {
		return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\n" . $timezone
			. "BEGIN:VTODO\r\nUID:task-1\r\nDTSTAMP:20261201T080000Z\r\nSUMMARY:Test\r\n" . $props
			. "END:VTODO\r\nEND:VCALENDAR\r\n";
	}

	private function info(string $props, string $timezone = ''): array {
		return ReminderInfo::fromData($this->ics($props, $timezone), 'Waiting');
	}

	public function testAllDayDueDate(): void {
		$info = $this->info("DUE;VALUE=DATE:20261207\r\nRRULE:FREQ=DAILY\r\n");
		$this->assertTrue($info['open']);
		$this->assertSame('task-1', $info['uid']);
		$this->assertSame(['date' => '2026-12-07'], $info['due']);
		$this->assertNull($info['followUp']);
		$this->assertSame([], $info['assignees']);
		// All-day dates are the same day everywhere
		$this->assertSame('2026-12-07', ReminderInfo::localDate($info['due'], new \DateTimeZone('Pacific/Auckland')));
	}

	public function testDueDateWithTimeDependsOnTheTimeZone(): void {
		$info = $this->info("DUE;TZID=Europe/Berlin:20261207T003000\r\n", self::BERLIN);
		$this->assertSame(['ts' => (new \DateTimeImmutable('2026-12-06T23:30:00Z'))->getTimestamp()], $info['due']);
		$this->assertSame('2026-12-07', ReminderInfo::localDate($info['due'], new \DateTimeZone('Europe/Berlin')));
		$this->assertSame('2026-12-06', ReminderInfo::localDate($info['due'], new \DateTimeZone('UTC')));
	}

	public function testCompletedAndCancelledTasksAreNotOpen(): void {
		$this->assertSame(['open' => false], $this->info("DUE;VALUE=DATE:20261207\r\nSTATUS:COMPLETED\r\n"));
		$this->assertSame(['open' => false], $this->info("DUE;VALUE=DATE:20261207\r\nCOMPLETED:20261207T080000Z\r\n"));
		$this->assertSame(['open' => false], $this->info("DUE;VALUE=DATE:20261207\r\nSTATUS:CANCELLED\r\n"));
	}

	public function testIsClosed(): void {
		$this->assertTrue(ReminderInfo::isClosed($this->ics("STATUS:COMPLETED\r\n")));
		$this->assertTrue(ReminderInfo::isClosed($this->ics("COMPLETED:20261207T080000Z\r\n")));
		$this->assertTrue(ReminderInfo::isClosed($this->ics("STATUS:CANCELLED\r\n")));
		$this->assertFalse(ReminderInfo::isClosed($this->ics("STATUS:IN-PROCESS\r\nPERCENT-COMPLETE:50\r\n")));
		// The word in the title alone does not close a task
		$this->assertFalse(ReminderInfo::isClosed(str_replace('SUMMARY:Test', 'SUMMARY:Not COMPLETED yet', $this->ics(''))));
		$this->assertFalse(ReminderInfo::isClosed('COMPLETED but no iCalendar'));
	}

	public function testFollowUpOnlyWithTheWaitingTag(): void {
		$alarm = "BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Follow-up\r\nX-TASKS-BOARD-FOLLOW-UP:1\r\nTRIGGER;VALUE=DATE-TIME:20261208T070000Z\r\nEND:VALARM\r\n";
		$info = $this->info("CATEGORIES:Office,waiting\r\n" . $alarm);
		$this->assertSame(['ts' => (new \DateTimeImmutable('2026-12-08T07:00:00Z'))->getTimestamp()], $info['followUp']);
		$this->assertNull($info['due']);

		// Without the tag there is nothing to remind of (and no due date either)
		$this->assertSame(['open' => false], ReminderInfo::fromData($this->ics("CATEGORIES:Office\r\n" . $alarm), 'Waiting'));
		$info = $this->info("CATEGORIES:Office\r\nDUE;VALUE=DATE:20261209\r\n" . $alarm);
		$this->assertNull($info['followUp']);
		$this->assertSame(['date' => '2026-12-09'], $info['due']);
	}

	public function testFollowUpFallsBackToTheStartDate(): void {
		$info = $this->info("CATEGORIES:Waiting\r\nDTSTART;VALUE=DATE:20261209\r\n");
		$this->assertSame(['date' => '2026-12-09'], $info['followUp']);
	}

	public function testAssignee(): void {
		$info = $this->info("DUE;VALUE=DATE:20261207\r\nATTENDEE;CN=Guest:mailto:guest@example.com\r\nATTENDEE;CN=Emma;X-NC-USERID=emma:mailto:emma@example.com\r\n");
		$this->assertSame(['emma'], $info['assignees']);
	}

	public function testTasksWithoutDatesOrInvalidDataAreSkipped(): void {
		$this->assertSame(['open' => false], $this->info("DTSTART;VALUE=DATE:20261207\r\n"));
		$this->assertSame(['open' => false], ReminderInfo::fromData("BEGIN:VCALENDAR\r\nDUE:broken", 'Waiting'));
		$this->assertSame(['open' => false], ReminderInfo::fromData("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:e\r\nDUE;VALUE=DATE:20261207\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", 'Waiting'));
	}

	public function testLocalDateWithoutDate(): void {
		$zone = new \DateTimeZone('UTC');
		$this->assertSame('', ReminderInfo::localDate(null, $zone));
		$this->assertSame('', ReminderInfo::localDate([], $zone));
	}

	public function testPruneMarks(): void {
		$marks = ['a' => '2026-12-04', 'b' => '2026-12-05', 'c' => '2026-12-07', 'd' => 7];
		$this->assertSame(['b' => '2026-12-05', 'c' => '2026-12-07'], ReminderInfo::pruneMarks($marks, '2026-12-05'));
	}
}
