<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Teams;

use OCA\TasksBoard\Service\AssignmentService;
use OCA\TasksBoard\Teams\TaskListTeamResourceProvider;
use OCP\DB\IResult;
use OCP\DB\QueryBuilder\IExpressionBuilder;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\IUserSession;
use PHPUnit\Framework\TestCase;

class TaskListTeamResourceProviderTest extends TestCase {
	public function testEveryMemberGetsTheirOwnAddress(): void {
		$rows = [
			$this->row(1, 'work', 'Work', 'VEVENT,VTODO'),
			$this->row(2, 'events', 'Events only', 'VEVENT'),
			$this->row(3, 'a', 'Agenda', 'VTODO'),
		];
		$own = $this->provider($rows, 'olaf')->getSharedWith('t1');
		$this->assertSame(['Agenda', 'Work'], array_map(fn ($r) => $r->getLabel(), $own));
		$this->assertSame('https://cloud/apps/tasks_board/calendars/work', $own[1]->getUrl());
		$this->assertSame('1', $own[1]->getId());
		$this->assertStringContainsString('fill="#ff0000"', (string)$own[1]->getIconSvg());

		$shared = $this->provider($rows, 'max m')->getSharedWith('t1');
		$this->assertSame('https://cloud/apps/tasks_board/calendars/work_shared_by_olaf', $shared[1]->getUrl());
	}

	public function testListsWithoutAccessAreLeftOut(): void {
		$this->assertSame([], $this->provider([$this->row(1, 'work', 'Work', 'VTODO')], 'anna', false)->getSharedWith('t1'));
	}

	public function testTeamsOfAListOnlyForThoseWithAccess(): void {
		$rows = [$this->row(1, 'work', 'Work', 'VTODO')];
		$this->assertSame([], $this->provider($rows, 'anna', false)->getTeamsForResource('1'));
		$this->assertSame(['t1'], $this->provider($rows, 'anna')->getTeamsForResource('1'));
	}

	public function testOnlyTaskListsBelongToATeam(): void {
		$rows = [$this->row(1, 'events', 'Events', 'VEVENT')];
		$this->assertSame([], $this->provider($rows, 'olaf')->getTeamsForResource('1'));
		$this->assertFalse($this->provider($rows, 'olaf')->isSharedWithTeam('t1', '1'));
		$rows = [$this->row(1, 'work', 'Work', 'VTODO')];
		$this->assertSame(['t1'], $this->provider($rows, 'olaf')->getTeamsForResource('1'));
		$this->assertTrue($this->provider($rows, 'olaf')->isSharedWithTeam('t1', '1'));
		$this->assertSame([], $this->provider($rows, 'olaf')->getTeamsForResource('1 OR 1'));
	}

	public function testOnlyHexColoursGetIntoTheIcon(): void {
		$this->assertStringContainsString('#AbCdEf80', TaskListTeamResourceProvider::colorIcon('#AbCdEf80'));
		foreach (['', 'red', '"/><script>alert(1)</script>', "#000000\n"] as $color) {
			$this->assertStringContainsString('fill="#0082c9"', TaskListTeamResourceProvider::colorIcon($color));
		}
	}

	private function row(int $id, string $uri, string $name, string $components): array {
		return ['id' => $id, 'principaluri' => 'principals/users/olaf', 'uri' => $uri, 'displayname' => $name,
			'calendarcolor' => '#ff0000', 'components' => $components, 'shareprincipal' => 'principals/circles/t1'];
	}

	private function provider(array $rows, string $userId, bool $member = true): TaskListTeamResourceProvider {
		$result = $this->createMock(IResult::class);
		$result->method('fetchAll')->willReturn($rows);
		$query = $this->createMock(IQueryBuilder::class);
		foreach (['select', 'selectAlias', 'from', 'innerJoin', 'where', 'andWhere'] as $method) {
			$query->method($method)->willReturnSelf();
		}
		$query->method('expr')->willReturn($this->createMock(IExpressionBuilder::class));
		$query->method('executeQuery')->willReturn($result);
		$db = $this->createMock(IDBConnection::class);
		$db->method('getQueryBuilder')->willReturn($query);
		$urls = $this->createMock(IURLGenerator::class);
		$urls->method('linkToRouteAbsolute')->willReturn('https://cloud/apps/tasks_board/');
		$user = $this->createMock(IUser::class);
		$user->method('getUID')->willReturn($userId);
		$session = $this->createMock(IUserSession::class);
		$session->method('getUser')->willReturn($user);
		$assignments = $this->createMock(AssignmentService::class);
		$assignments->method('isMember')->willReturn($member);
		return new TaskListTeamResourceProvider($db, $urls, $session, $assignments);
	}
}
