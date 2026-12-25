<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\AssignmentService;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\IGroupManager;
use OCP\IUserManager;
use OCP\Notification\IManager;
use OCP\Notification\INotification;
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
		$this->assertSame(['max', 'olaf'], AssignmentService::commentRecipients([['uid' => 'max', 'assignedBy' => 'olaf']], 'anna'));
		$this->assertSame(['olaf'], AssignmentService::commentRecipients([['uid' => 'anna', 'assignedBy' => 'olaf']], 'anna'));
		$this->assertSame(['max'], AssignmentService::commentRecipients([['uid' => 'max', 'assignedBy' => 'max']], 'anna'));
		$this->assertSame(['max'], AssignmentService::commentRecipients([['uid' => 'max', 'assignedBy' => '']], 'anna'));
		$this->assertSame([], AssignmentService::commentRecipients([], 'anna'));
	}

	public function testSeveralPersonsPerTask(): void {
		$vtodo = Reader::read(implode("\r\n", [
			'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN', 'BEGIN:VTODO', 'UID:t1',
			'ATTENDEE;X-NC-USERID=max;X-TASKS-BOARD-ASSIGNED-BY=max:mailto:max@example.com',
			'ATTENDEE;CN=Guest:mailto:guest@example.com',
			'ATTENDEE;X-NC-USERID=anna;X-TASKS-BOARD-ASSIGNED-BY=max:urn:x-nextcloud:user:anna',
			'END:VTODO', 'END:VCALENDAR', '',
		]))->VTODO;
		$people = AssignmentService::readAssignees($vtodo);
		$this->assertSame(['max', 'anna'], array_column($people, 'uid'));

		// Only the new person hears of the assignment, never the person who assigns
		$this->assertSame(['anna'], AssignmentService::assignedRecipients($people, ['anna'], 'max'));
		$this->assertSame([], AssignmentService::assignedRecipients($people, ['max'], 'max'));
		$this->assertSame([], AssignmentService::assignedRecipients($people, ['stranger'], 'olaf'));
		$this->assertSame(['max', 'anna'], AssignmentService::assignedRecipients($people, null, 'olaf'));

		// Everyone who shares the task hears that it is done
		$this->assertSame(['anna'], AssignmentService::completedRecipients($people, 'max'));
		$this->assertSame(['max'], AssignmentService::completedRecipients($people, 'anna'));
		// With one person only whoever assigned it, as before
		$this->assertSame(['max'], AssignmentService::completedRecipients([$people[1]], 'anna'));
		$this->assertSame([], AssignmentService::completedRecipients([$people[0]], 'max'));

		$this->assertSame(['max', 'anna'], AssignmentService::commentRecipients($people, 'olaf'));
	}

	public function testCommentExcerptIsOneShortLine(): void {
		$this->assertSame('First line second line', AssignmentService::commentExcerpt("  First line\n\nsecond   line "));
		$this->assertSame('Parts ordered, see offer delivery', AssignmentService::commentExcerpt("Parts **ordered**, see [offer](https://example.com)\n- [x] delivery"));
		$excerpt = AssignmentService::commentExcerpt(str_repeat('ä', 300));
		$this->assertSame(160, mb_strlen($excerpt));
		$this->assertSame('…', mb_substr($excerpt, -1));
	}

	/**
	 * Calls notify() for a stored task
	 *
	 * @param string $actorId Who made the change
	 * @param string $type assigned or completed
	 * @param array<string, string> $assignees User id => who assigned that person
	 * @param string[]|null $persons Who is newly assigned
	 * @return array{sent: string[], removed: string[]} User ids ('*': everyone)
	 */
	private function notify(string $actorId, string $type, array $assignees, ?array $persons = null, array $off = []): array {
		$attendees = '';
		foreach ($assignees as $uid => $assignedBy) {
			$attendees .= "ATTENDEE;X-NC-USERID=$uid;X-TASKS-BOARD-ASSIGNED-BY=$assignedBy:urn:x-nextcloud:user:$uid\r\n";
		}
		$vtodo = Reader::read("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\nBEGIN:VTODO\r\nUID:t1\r\nSTATUS:"
			. ($type === 'completed' ? 'COMPLETED' : 'NEEDS-ACTION') . "\r\n" . $attendees . "END:VTODO\r\nEND:VCALENDAR\r\n")->VTODO;

		$log = ['sent' => [], 'removed' => []];
		$users = new \SplObjectStorage();
		$manager = $this->createMock(IManager::class);
		$manager->method('createNotification')->willReturnCallback(function () use ($users) {
			$notification = $this->createMock(INotification::class);
			foreach (['setApp', 'setDateTime', 'setObject', 'setSubject'] as $method) {
				$notification->method($method)->willReturnSelf();
			}
			$notification->method('setUser')->willReturnCallback(function (string $uid) use ($notification, $users) {
				$users[$notification] = $uid;
				return $notification;
			});
			return $notification;
		});
		$manager->method('notify')->willReturnCallback(function ($notification) use (&$log, $users): void {
			$log['sent'][] = $users[$notification];
		});
		$manager->method('markProcessed')->willReturnCallback(function ($notification) use (&$log, $users): void {
			$log['removed'][] = isset($users[$notification]) ? $users[$notification] : '*';
		});

		$service = $this->getMockBuilder(AssignmentService::class)
			->setConstructorArgs([
				$this->createMock(IDBConnection::class),
				$this->createMock(IUserManager::class),
				$this->createMock(IGroupManager::class),
				$this->createMock(IConfig::class),
				$manager,
			])
			->onlyMethods(['resolveCalendar', 'getTask', 'getMemberIds', 'isMember', 'wantsNotification'])
			->getMock();
		$service->method('resolveCalendar')->willReturn(['id' => 7, 'owner' => 'olaf', 'uri' => 'work', 'displayName' => 'Work']);
		$service->method('getTask')->willReturn($vtodo);
		$service->method('getMemberIds')->willReturn(['olaf', 'max', 'anna', 'emma']);
		$service->method('isMember')->willReturnCallback(fn (array $calendar, string $uid): bool => $uid !== 'stranger');
		$service->method('wantsNotification')->willReturnCallback(fn (string $uid, string $pref): bool => $uid !== 'emma' && !in_array("$uid:$pref", $off, true));
		$service->notify($actorId, $type, 'work', 't1.ics', '', $persons);
		return $log;
	}

	public function testAddingAPersonLeavesTheNotificationsOfTheOthers(): void {
		$log = $this->notify('olaf', 'assigned', ['max' => 'olaf', 'anna' => 'olaf'], ['anna']);
		$this->assertSame(['anna'], $log['sent']);
		$this->assertNotContains('max', $log['removed']);
		$this->assertNotContains('*', $log['removed']);

		// Without access to the list or switched off: nothing is sent
		$this->assertSame(['anna'], $this->notify('olaf', 'assigned', ['anna' => 'olaf', 'emma' => 'olaf', 'stranger' => 'olaf'], ['anna', 'emma', 'stranger'])['sent']);
	}

	public function testRemovingAPersonRemovesOnlyTheirNotification(): void {
		$log = $this->notify('olaf', 'assigned', ['anna' => 'olaf'], []);
		$this->assertSame([], $log['sent']);
		$this->assertContains('max', $log['removed']);
		$this->assertNotContains('anna', $log['removed']);
		// Nobody left
		$this->assertSame(['*'], $this->notify('olaf', 'assigned', [], [])['removed']);
	}

	public function testCompletingRemovesTheNotificationsAndTellsTheAssignerOnce(): void {
		$log = $this->notify('max', 'completed', ['max' => 'olaf', 'anna' => 'olaf']);
		$this->assertSame(['max', 'anna'], $log['removed']);
		$this->assertSame(['olaf', 'anna'], $log['sent']);
		// Completed by whoever assigned it: only the notification goes away
		$this->assertSame(['sent' => [], 'removed' => ['anna']], $this->notify('olaf', 'completed', ['anna' => 'olaf']));
	}

	public function testSharedCompletionCanBeTurnedOffPerRecipient(): void {
		$persons = ['max' => 'olaf', 'anna' => 'olaf'];
		$this->assertSame(['olaf', 'anna'], $this->notify('max', 'completed', $persons)['sent']);
		$this->assertSame(['olaf'], $this->notify('max', 'completed', $persons, null, ['anna:notifyCompletedShared'])['sent']);
		// The setting for tasks one assigned is a different one
		$this->assertSame(['olaf', 'anna'], $this->notify('max', 'completed', $persons, null, ['anna:notifyCompleted', 'olaf:notifyCompletedShared'])['sent']);
	}
}
