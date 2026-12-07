<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

declare(strict_types=1);

namespace OCA\TasksBoard\Listeners;

use OCA\TasksBoard\Service\ReminderInfo;
use OCA\TasksBoard\Service\ReminderService;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;

/**
 * Removes the due and follow-up reminders of a task as soon as it is
 * completed, cancelled or deleted - in Tasks Board or in any other app.
 *
 * @template-implements IEventListener<Event>
 */
class TaskClosedListener implements IEventListener {
	/** Calendar object events it listens to (class names without namespace) */
	public const EVENTS = ['CalendarObjectUpdatedEvent', 'CalendarObjectMovedToTrashEvent', 'CalendarObjectDeletedEvent'];

	public function __construct(
		private ReminderService $reminders,
	) {
	}

	public function handle(Event $event): void {
		if (!method_exists($event, 'getObjectData') || !method_exists($event, 'getCalendarId')) {
			return;
		}
		$object = $event->getObjectData();
		if (($object['component'] ?? '') !== 'vtodo' || empty($object['uid'])) {
			return;
		}
		// A changed task only if it is closed now; a deleted one always
		if (str_ends_with($event::class, '\\CalendarObjectUpdatedEvent')) {
			$data = $object['calendardata'] ?? '';
			if (is_resource($data)) {
				$data = stream_get_contents($data);
			}
			if (!ReminderInfo::isClosed((string)$data)) {
				return;
			}
		}
		$this->reminders->dismiss((int)$event->getCalendarId(), (string)$object['uid']);
	}
}
