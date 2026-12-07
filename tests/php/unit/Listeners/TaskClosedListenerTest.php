<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Listeners;

use OCA\TasksBoard\Listeners\TaskClosedListener;
use OCA\TasksBoard\Service\ReminderService;
use PHPUnit\Framework\TestCase;

class TaskClosedListenerTest extends TestCase {
	/** Records the dismissed reminders instead of touching the notifications */
	private function reminders(): ReminderService {
		return new class extends ReminderService {
			public array $dismissed = [];

			public function __construct() {
			}

			public function dismiss(int $calendarId, string $taskUid): void {
				$this->dismissed[] = [$calendarId, $taskUid];
			}
		};
	}

	/** An event of the running Nextcloud: public since 32, in the DAV app before */
	private function event(string $name, array $object): object {
		$class = class_exists('OCP\\Calendar\\Events\\' . $name) ? 'OCP\\Calendar\\Events\\' . $name : 'OCA\\DAV\\Events\\' . $name;
		return new $class(7, ['id' => 7], [], $object);
	}

	private function task(string $props, string $component = 'vtodo'): array {
		return [
			'uid' => 'task-1',
			'component' => $component,
			'calendardata' => "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\nBEGIN:VTODO\r\nUID:task-1\r\nDTSTAMP:20261201T080000Z\r\nSUMMARY:Test\r\n"
				. $props . "END:VTODO\r\nEND:VCALENDAR\r\n",
		];
	}

	public function testClosedTaskLosesItsReminders(): void {
		$reminders = $this->reminders();
		$listener = new TaskClosedListener($reminders);
		$listener->handle($this->event('CalendarObjectUpdatedEvent', $this->task("STATUS:COMPLETED\r\n")));
		$listener->handle($this->event('CalendarObjectUpdatedEvent', $this->task("STATUS:CANCELLED\r\n")));
		$this->assertSame([[7, 'task-1'], [7, 'task-1']], $reminders->dismissed);
	}

	public function testOpenTasksAndEventsAreLeftAlone(): void {
		$reminders = $this->reminders();
		$listener = new TaskClosedListener($reminders);
		$listener->handle($this->event('CalendarObjectUpdatedEvent', $this->task("STATUS:IN-PROCESS\r\n")));
		$listener->handle($this->event('CalendarObjectUpdatedEvent', $this->task("STATUS:COMPLETED\r\n", 'vevent')));
		$listener->handle($this->event('CalendarObjectMovedToTrashEvent', $this->task('', 'vevent')));
		$this->assertSame([], $reminders->dismissed);
	}

	public function testDeletedTaskLosesItsReminders(): void {
		$reminders = $this->reminders();
		$listener = new TaskClosedListener($reminders);
		$listener->handle($this->event('CalendarObjectMovedToTrashEvent', $this->task('')));
		$listener->handle($this->event('CalendarObjectDeletedEvent', $this->task('')));
		$this->assertSame([[7, 'task-1'], [7, 'task-1']], $reminders->dismissed);
	}
}
