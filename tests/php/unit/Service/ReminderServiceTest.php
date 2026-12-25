<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\AssignmentService;
use OCA\TasksBoard\Service\ReminderService;
use OCP\DB\IResult;
use OCP\DB\QueryBuilder\IExpressionBuilder;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IAppConfig;
use OCP\ICacheFactory;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\Notification\IManager as INotificationManager;
use OCP\Notification\INotification;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class ReminderServiceTest extends TestCase {
	public function testRunStartsFromTheBeginningWithoutCursor(): void {
		$this->assertSame([[0, null]], ReminderService::passes(0));
	}

	public function testRunGoesOnFromTheCursorAndComesRound(): void {
		// From the task after 4711 to the last one, then from the first one up to 4711
		$this->assertSame([[4711, null], [0, 4711]], ReminderService::passes(4711));
	}

	/** @var string[] Recipients of the sent notifications */
	private array $reminded = [];
	/** @var string[] Persons who turned the reminder off */
	private array $off = [];
	private string $zone = 'UTC';
	private string $today = '';

	protected function setUp(): void {
		// A time zone in which it is about noon, so it is never before 6 o'clock
		$offset = 12 - (int)gmdate('G');
		$this->zone = 'Etc/GMT' . ($offset > 0 ? '-' . $offset : '+' . -$offset);
		$this->today = (new \DateTimeImmutable('now', new \DateTimeZone($this->zone)))->format('Y-m-d');
		$this->reminded = [];
		$this->off = [];
	}

	public function testEveryPersonIsRemindedOnce(): void {
		$service = $this->service();
		$this->remind($service, ['anna', 'max']);
		$this->remind($service, ['anna', 'max']);
		$this->assertSame(['anna', 'max'], $this->reminded);
	}

	public function testNextPersonIsRemindedAfterTheFirstWasRemoved(): void {
		$service = $this->service();
		$this->off = ['max'];
		$this->remind($service, ['anna', 'max']);
		$this->off = [];
		$this->remind($service, ['max']);
		$this->assertSame(['anna', 'max'], $this->reminded);
	}

	public function testNextPersonIsNotRemindedTwiceAfterTheFirstWasRemoved(): void {
		$service = $this->service();
		$this->off = ['anna'];
		$this->remind($service, ['anna', 'max']);
		$this->remind($service, ['max']);
		$this->assertSame(['max'], $this->reminded);
	}

	public function testMarkOfAnEarlierVersionCountsForTheFirstPerson(): void {
		$service = $this->service(['due:7:t1' => $this->today]);
		$this->remind($service, ['anna']);
		$this->assertSame([], $this->reminded);
		// The others were not reminded by the earlier version
		$this->remind($service, ['anna', 'max']);
		$this->assertSame(['max'], $this->reminded);
		// From then on the mark belongs to that person, not to whoever is first
		$this->remind($service, ['otto', 'anna']);
		$this->assertSame(['max', 'otto'], $this->reminded);
	}

	private function service(array $marks = []): ReminderService {
		$config = $this->createMock(IConfig::class);
		$config->method('getUserValue')->willReturnCallback(fn (string $user, string $app, string $key, $default = '') => $key === 'timezone' ? $this->zone : $default);

		$assignments = $this->createMock(AssignmentService::class);
		$assignments->method('isMember')->willReturn(true);
		$assignments->method('objectId')->willReturn('7:t1');
		$assignments->method('wantsNotification')->willReturnCallback(fn (string $user): bool => !in_array($user, $this->off, true));

		$manager = $this->createMock(INotificationManager::class);
		$manager->method('createNotification')->willReturnCallback(function (): INotification {
			$notification = $this->createMock(INotification::class);
			foreach (['setApp', 'setDateTime', 'setObject', 'setSubject'] as $method) {
				$notification->method($method)->willReturnSelf();
			}
			$notification->method('setUser')->willReturnCallback(function (string $user) use ($notification): INotification {
				$notification->method('getUser')->willReturn($user);
				return $notification;
			});
			return $notification;
		});
		$manager->method('notify')->willReturnCallback(function (INotification $notification): void {
			$this->reminded[] = $notification->getUser();
		});

		$db = $this->createMock(IDBConnection::class);
		// Only used to read the title of a task, which stays empty here
		$query = $this->createMock(IQueryBuilder::class);
		foreach (['select', 'from', 'where'] as $method) {
			$query->method($method)->willReturnSelf();
		}
		$query->method('expr')->willReturn($this->createMock(IExpressionBuilder::class));
		$query->method('executeQuery')->willReturn($this->createMock(IResult::class));
		$db->method('getQueryBuilder')->willReturn($query);

		$service = new ReminderService($db, $config, $this->createMock(IAppConfig::class), $this->createMock(ICacheFactory::class), $manager, $assignments, $this->createMock(LoggerInterface::class));
		$property = new \ReflectionProperty($service, 'marks');
		$property->setAccessible(true);
		$property->setValue($service, $marks);
		return $service;
	}

	/**
	 * Runs the reminders of one task that is due today
	 *
	 * @param string[] $assignees The assigned persons
	 */
	private function remind(ReminderService $service, array $assignees): void {
		// The preferences are cached per run only, so a new cache for every run
		$memo = ['member' => [], 'template' => [], 'zone' => [], 'wants' => []];
		$row = ['id' => 1, 'etag' => 'e', 'uri' => 't1.ics', 'calendarid' => 7, 'principaluri' => 'principals/users/boss', 'calendaruri' => 'work', 'displayname' => 'Work'];
		$info = ['open' => true, 'uid' => 't1', 'assignees' => $assignees, 'due' => ['date' => $this->today], 'followUp' => null];
		$method = new \ReflectionMethod($service, 'remind');
		$method->setAccessible(true);
		$method->invokeArgs($service, [$row, $info, &$memo, false, 60]);
	}
}
