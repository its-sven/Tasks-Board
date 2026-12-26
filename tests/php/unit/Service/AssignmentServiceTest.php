<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\AssignmentService;
use OCA\TasksBoard\Service\TeamService;
use OCP\DB\IResult;
use OCP\DB\QueryBuilder\IExpressionBuilder;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\IGroupManager;
use OCP\IUser;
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
		$this->assertSame(['x'], $shares['teams']);
	}

	public function testTeamMembersHaveAccess(): void {
		$rows = [['principaluri' => 'principals/circles/t1', 'access' => 3]];
		$service = $this->shared($rows, ['max' => ['t1'], 'anna' => ['t2']]);
		$calendar = ['id' => 7, 'owner' => 'olaf'];
		$this->assertTrue($service->isMember($calendar, 'max'));
		// In another team, or left the team
		$this->assertFalse($service->isMember($calendar, 'anna'));
		$this->assertFalse($service->isMember($calendar, 'left'));
		$this->assertSame(['olaf', 'max'], $service->getMemberIds($calendar));
	}

	public function testRemovingTheTeamShareForOneselfEndsTheAccess(): void {
		$rows = [
			['principaluri' => 'principals/circles/t1', 'access' => 3],
			['principaluri' => 'principals/users/max', 'access' => 5],
		];
		$service = $this->shared($rows, ['max' => ['t1'], 'anna' => ['t1']]);
		$calendar = ['id' => 7, 'owner' => 'olaf'];
		$this->assertFalse($service->isMember($calendar, 'max'));
		$this->assertSame(['olaf', 'anna'], $service->getMemberIds($calendar));
	}

	public function testListsWithoutATeamShareDoNotAskForTeams(): void {
		$teams = $this->createMock(TeamService::class);
		$teams->expects($this->never())->method('getTeamIds');
		$teams->expects($this->never())->method('getUserIds');
		$service = $this->shared([['principaluri' => 'principals/users/anna', 'access' => 3]], [], $teams);
		$this->assertFalse($service->isMember(['id' => 7, 'owner' => 'olaf'], 'max'));
		$this->assertSame(['olaf', 'anna'], $service->getMemberIds(['id' => 7, 'owner' => 'olaf']));
	}

	/**
	 * A service with these shares of the list; every user exists and is enabled
	 *
	 * @param array[] $rows Rows of oc_dav_shares
	 * @param array<string, string[]> $teamsOf User id => teams, "left" is still in the member list
	 */
	private function shared(array $rows, array $teamsOf, ?TeamService $teams = null): AssignmentService {
		$result = $this->createMock(IResult::class);
		$result->method('fetchAll')->willReturn($rows);
		$query = $this->createMock(IQueryBuilder::class);
		foreach (['select', 'from', 'where', 'andWhere'] as $method) {
			$query->method($method)->willReturnSelf();
		}
		$query->method('executeQuery')->willReturn($result);
		$query->method('expr')->willReturn($this->createMock(IExpressionBuilder::class));
		$db = $this->createMock(IDBConnection::class);
		$db->method('getQueryBuilder')->willReturn($query);
		$users = $this->createMock(IUserManager::class);
		$users->method('get')->willReturnCallback(function (string $uid) {
			$user = $this->createMock(IUser::class);
			$user->method('getUID')->willReturn($uid);
			$user->method('isEnabled')->willReturn(true);
			return $user;
		});
		if ($teams === null) {
			$teams = $this->createMock(TeamService::class);
			$teams->method('getUserIds')->willReturn([...array_keys($teamsOf), 'left']);
			$teams->method('getTeamIds')->willReturnCallback(fn (IUser $user): array => $teamsOf[$user->getUID()] ?? []);
		}
		return new AssignmentService($db, $users, $this->createMock(IGroupManager::class), $this->createMock(IConfig::class), $this->createMock(IManager::class), $teams);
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
		$this->assertSame(['author' => 'anna', 'text' => 'Waiting for, the offer', 'mentions' => []], AssignmentService::findComment($vtodo, 'c1'));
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

	public function testMentionsOfAComment(): void {
		$vtodo = Reader::read(implode("\r\n", [
			'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN', 'BEGIN:VTODO', 'UID:t1',
			'COMMENT;X-TASKS-BOARD-ID=c1;X-TASKS-BOARD-AUTHOR=olaf;X-TASKS-BOARD-MENTIONS=max%20m%3B=Max%20M anna=Anna gone=Gone broken:Hi @Max M and @Anna',
			'COMMENT;X-TASKS-BOARD-ID=c2;X-TASKS-BOARD-AUTHOR=olaf:mail anna@example.com',
			'END:VTODO', 'END:VCALENDAR', '',
		]))->VTODO;
		// Only persons whose name is still in the text, with any user id
		$this->assertSame(['max m;', 'anna'], AssignmentService::findComment($vtodo, 'c1')['mentions']);
		$this->assertSame([], AssignmentService::findComment($vtodo, 'c2')['mentions']);
	}

	public function testMentionedPersonsGetOneNotification(): void {
		// max is assigned and mentioned: only the mention, anna is told without being assigned
		$log = $this->comment(['max', 'anna']);
		$this->assertSame(['mention:max', 'mention:anna'], $log['sent']);
		// Who is assigned and not mentioned still hears of the comment
		$this->assertSame(['mention:anna', 'comment:max'], $this->comment(['anna'])['sent']);
	}

	public function testNoMentionForOneselfOrWithoutAccess(): void {
		$this->assertSame(['comment:max'], $this->comment(['olaf', 'stranger'])['sent']);
	}

	public function testMentionSettings(): void {
		// Own setting: independent of the one for comments
		$this->assertSame(['mention:max'], $this->comment(['max'], ['max:notifyComment'])['sent']);
		// Mentions turned off: the comment notification as before, for others nothing
		$this->assertSame(['comment:max'], $this->comment(['max', 'anna'], ['max:notifyMention', 'anna:notifyMention'])['sent']);
	}

	public function testAChangedCommentTellsOnlyTheNewlyMentioned(): void {
		$log = $this->comment(['max', 'anna'], [], 'mention', ['anna', 'olaf', 'stranger', 'emil']);
		$this->assertSame(['mention:anna'], $log['sent']);
		// An earlier notification about this comment is replaced
		$this->assertSame(['anna'], $log['removed']);
		$this->assertSame([], $this->comment(['max'], [], 'mention', null)['sent']);
		// Only for comments the person wrote
		$this->assertSame([], $this->comment(['anna'], [], 'mention', ['anna'], 'max')['sent']);
	}

	/**
	 * Calls notify() for a comment of olaf in a task assigned to max
	 *
	 * @param string[] $mentioned Who the comment mentions
	 * @param string[] $off Settings that are turned off ("uid:pref")
	 * @return array{sent: string[], removed: string[]} "subject:uid" and user ids
	 */
	private function comment(array $mentioned, array $off = [], string $type = 'comment', ?array $persons = null, string $actorId = 'olaf'): array {
		$names = implode(' ', array_map(fn (string $uid): string => "$uid=$uid", $mentioned));
		$text = implode(' ', array_map(fn (string $uid): string => "@$uid", $mentioned));
		$vtodo = Reader::read("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\nBEGIN:VTODO\r\nUID:t1\r\n"
			. "ATTENDEE;X-NC-USERID=max;X-TASKS-BOARD-ASSIGNED-BY=olaf:urn:x-nextcloud:user:max\r\n"
			. "COMMENT;X-TASKS-BOARD-ID=c1;X-TASKS-BOARD-AUTHOR=olaf;X-TASKS-BOARD-MENTIONS=$names:$text\r\n"
			. "END:VTODO\r\nEND:VCALENDAR\r\n")->VTODO;
		return $this->call($vtodo, $actorId, $type, $persons, $off, 'c1');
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

		$log = $this->call($vtodo, $actorId, $type, $persons, $off);
		return $log;
	}

	private function call(object $vtodo, string $actorId, string $type, ?array $persons, array $off, string $commentId = ''): array {
		$log = ['sent' => [], 'removed' => []];
		$subjects = new \SplObjectStorage();
		$users = new \SplObjectStorage();
		$manager = $this->createMock(IManager::class);
		$manager->method('createNotification')->willReturnCallback(function () use ($users, $subjects) {
			$notification = $this->createMock(INotification::class);
			$notification->method('setSubject')->willReturnCallback(function (string $subject) use ($notification, $subjects) {
				$subjects[$notification] = $subject;
				return $notification;
			});
			foreach (['setApp', 'setDateTime', 'setObject'] as $method) {
				$notification->method($method)->willReturnSelf();
			}
			$notification->method('setUser')->willReturnCallback(function (string $uid) use ($notification, $users) {
				$users[$notification] = $uid;
				return $notification;
			});
			return $notification;
		});
		$manager->method('notify')->willReturnCallback(function ($notification) use (&$log, $users, $subjects, $commentId): void {
			$log['sent'][] = ($commentId === '' ? '' : $subjects[$notification] . ':') . $users[$notification];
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
				$this->createMock(TeamService::class),
			])
			->onlyMethods(['resolveCalendar', 'getTask', 'getMemberIds', 'isMember', 'wantsNotification'])
			->getMock();
		$service->method('resolveCalendar')->willReturn(['id' => 7, 'owner' => 'olaf', 'uri' => 'work', 'displayName' => 'Work']);
		$service->method('getTask')->willReturn($vtodo);
		$service->method('getMemberIds')->willReturn(['olaf', 'max', 'anna', 'emma']);
		$service->method('isMember')->willReturnCallback(fn (array $calendar, string $uid): bool => $uid !== 'stranger');
		$service->method('wantsNotification')->willReturnCallback(fn (string $uid, string $pref): bool => $uid !== 'emma' && !in_array("$uid:$pref", $off, true));
		$service->notify($actorId, $type, 'work', 't1.ics', $commentId, $persons);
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
