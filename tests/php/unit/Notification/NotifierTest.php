<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Notification;

use OCA\TasksBoard\Notification\Notifier;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\Notification\IManager;
use OCP\Notification\INotification;
use OCP\Server;
use OCP\ServerVersion;
use PHPUnit\Framework\TestCase;

class NotifierTest extends TestCase {
	private function notifier(bool $linkOnTaskName): Notifier {
		$args = [Server::get(IURLGenerator::class), Server::get(IUserManager::class), Server::get(ServerVersion::class)];
		return $linkOnTaskName
			? new class(...$args) extends Notifier {
				protected function linkOnTaskName(): bool {
					return true;
				}
			}
			: new class(...$args) extends Notifier {
				protected function linkOnTaskName(): bool {
					return false;
				}
			};
	}

	private function dueReminder(): INotification {
		$notification = Server::get(IManager::class)->createNotification();
		$notification->setApp('tasks_board')
			->setUser('anna')
			->setDateTime(new \DateTime())
			->setObject('due', 'due:12:task-1')
			->setSubject('due', [
				'summary' => 'Order parts',
				'owner' => 'anna',
				'calendarUri' => 'projects',
				'calendarName' => 'Projects',
				'objectUri' => 'task-1.ics',
				'date' => '2026-12-09',
			]);
		return $notification;
	}

	private function mention(): INotification {
		$notification = $this->dueReminder();
		$notification->setSubject('mention', [
			'actor' => 'olaf',
			'summary' => 'Order parts',
			'owner' => 'olaf',
			'calendarUri' => 'projects',
			'calendarName' => 'Projects',
			'objectUri' => 'task-1.ics',
			'excerpt' => '@Anna please check',
		]);
		return $notification;
	}

	public function testAMentionNamesTheTaskAndLinksToItAsTheRecipientSeesIt(): void {
		$prepared = $this->notifier(false)->prepare($this->mention(), 'en');
		$this->assertSame('olaf mentioned you in a comment: Order parts', $prepared->getParsedSubject());
		$this->assertSame("@Anna please check\nList: Projects", $prepared->getParsedMessage());
		$this->assertTrue(str_ends_with($prepared->getLink(), '/calendars/projects_shared_by_olaf/tasks/task-1.ics'), $prepared->getLink());
		$this->assertSame('olaf hat dich in einem Kommentar erwähnt: Order parts', $this->notifier(false)->prepare($this->mention(), 'de')->getParsedSubject());
		// Where the link breaks the push, the task name carries it
		$this->assertSame('', $this->notifier(true)->prepare($this->mention(), 'en')->getLink());
	}

	public function testOnlyNextcloud3406And3503BreakThePushWithALink(): void {
		$this->assertTrue(Notifier::linkBreaksPush([34, 0, 6, 1]));
		$this->assertTrue(Notifier::linkBreaksPush([35, 0, 3, 2]));
		$this->assertFalse(Notifier::linkBreaksPush([34, 0, 5, 1]));
		$this->assertFalse(Notifier::linkBreaksPush([34, 0, 7, 0]));
		$this->assertFalse(Notifier::linkBreaksPush([35, 0, 2, 0]));
		$this->assertFalse(Notifier::linkBreaksPush([35, 0, 4, 0]));
		$this->assertFalse(Notifier::linkBreaksPush([33, 0, 6, 0]));
	}

	public function testTheNotificationLinksToTheTask(): void {
		$prepared = $this->notifier(false)->prepare($this->dueReminder(), 'en');
		$this->assertSame('Due today: Order parts', $prepared->getParsedSubject());
		$this->assertTrue(str_ends_with($prepared->getLink(), '/apps/tasks_board/calendars/projects/tasks/task-1.ics'), $prepared->getLink());
		$this->assertFalse(isset($prepared->getRichSubjectParameters()['task']['link']));
	}

	public function testTheTextIsInTheLanguageOfTheUser(): void {
		$notifier = $this->notifier(false);
		$this->assertSame("Échéance aujourd’hui\u{00A0}: Order parts", $notifier->prepare($this->dueReminder(), 'fr')->getParsedSubject());
		$this->assertSame('Heute fällig: Order parts', $notifier->prepare($this->dueReminder(), 'de_DE')->getParsedSubject());
		$this->assertSame('Due today: Order parts', $notifier->prepare($this->dueReminder(), 'nl')->getParsedSubject());
	}

	public function testWhereTheLinkBreaksThePushTheTaskNameCarriesIt(): void {
		$prepared = $this->notifier(true)->prepare($this->dueReminder(), 'en');
		$this->assertSame('', $prepared->getLink());
		$link = $prepared->getRichSubjectParameters()['task']['link'] ?? '';
		$this->assertTrue(str_ends_with($link, '/apps/tasks_board/calendars/projects/tasks/task-1.ics'), $link);
		$this->assertSame('Due today: Order parts', $prepared->getParsedSubject());
	}
}
