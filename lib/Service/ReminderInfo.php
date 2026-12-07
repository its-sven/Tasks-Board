<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use Sabre\VObject\Component;
use Sabre\VObject\Property\ICalendar\DateTime;
use Sabre\VObject\Reader;

/**
 * What the reminder job needs to know about a task, read once from its
 * iCalendar data and kept in a cache until the task changes:
 *
 * - open:     neither completed nor cancelled
 * - uid:      UID of the task (key of the sent marks)
 * - assignee: user id of the assigned person (X-NC-USERID) or null
 * - due:      due date, see when()
 * - followUp: follow-up date of a waiting task (waiting tag set), see when()
 *
 * A date is ['date' => 'Y-m-d'] for all-day values and ['ts' => unix time]
 * for values with a time; the day depends on the time zone of the recipient.
 */
class ReminderInfo {
	/**
	 * Reads the reminder data of a task from its iCalendar data
	 *
	 * @param string $data iCalendar data of the calendar object
	 * @param string $waitingTag The waiting tag of the instance
	 * @return array{open: bool, uid?: string, assignee?: string|null, due?: array|null, followUp?: array|null}
	 */
	public static function fromData(string $data, string $waitingTag): array {
		// Cheap pre-filter before parsing: without a due date or the waiting tag
		// there is nothing to remind of
		if (stripos($data, "\nDUE") === false && ($waitingTag === '' || mb_stripos($data, $waitingTag) === false)) {
			return ['open' => false];
		}
		try {
			$vtodo = Reader::read($data)->VTODO ?? null;
		} catch (\Throwable $e) {
			return ['open' => false];
		}
		if (!$vtodo instanceof Component) {
			return ['open' => false];
		}
		return self::fromTodo($vtodo, $waitingTag);
	}

	/**
	 * Whether the iCalendar data holds a completed or cancelled task
	 *
	 * @param string $data iCalendar data of the calendar object
	 * @return bool
	 */
	public static function isClosed(string $data): bool {
		// Cheap pre-filter before parsing: an open task has neither word
		if (stripos($data, 'COMPLETED') === false && stripos($data, 'CANCELLED') === false) {
			return false;
		}
		try {
			$vtodo = Reader::read($data)->VTODO ?? null;
		} catch (\Throwable $e) {
			return false;
		}
		return $vtodo instanceof Component && !self::isOpen($vtodo);
	}

	/**
	 * Reads the reminder data of a parsed task
	 *
	 * @param Component $vtodo The task
	 * @param string $waitingTag The waiting tag of the instance
	 * @return array{open: bool, uid?: string, assignee?: string|null, due?: array|null, followUp?: array|null}
	 */
	public static function fromTodo(Component $vtodo, string $waitingTag): array {
		if (!self::isOpen($vtodo)) {
			return ['open' => false];
		}
		$assignee = null;
		foreach ($vtodo->select('ATTENDEE') as $attendee) {
			$uid = isset($attendee['X-NC-USERID']) ? (string)$attendee['X-NC-USERID'] : '';
			if ($uid !== '') {
				$assignee = $uid;
				break;
			}
		}
		$followUp = null;
		if ($waitingTag !== '' && self::hasTag($vtodo, $waitingTag)) {
			$followUp = self::when(self::followUpProperty($vtodo));
		}
		return [
			'open' => true,
			'uid' => (string)$vtodo->UID,
			'assignee' => $assignee,
			'due' => $vtodo->DUE instanceof DateTime ? self::when($vtodo->DUE) : null,
			'followUp' => $followUp,
		];
	}

	/**
	 * A date property as stored in the info: all-day values as date, values
	 * with a time as unix time (floating times count as UTC, as before 1.6.3)
	 *
	 * @param DateTime|null $property DUE, DTSTART or the trigger of a reminder
	 * @return array{date: string}|array{ts: int}|null
	 */
	public static function when(?DateTime $property): ?array {
		if ($property === null) {
			return null;
		}
		try {
			$date = $property->getDateTime();
		} catch (\Throwable $e) {
			return null;
		}
		return $property->hasTime() ? ['ts' => $date->getTimestamp()] : ['date' => $date->format('Y-m-d')];
	}

	/**
	 * The day (Y-m-d) of a stored date in a time zone ('' without a date)
	 *
	 * @param array|null $when As returned by when()
	 * @param \DateTimeZone $zone The time zone of the recipient
	 * @return string
	 */
	public static function localDate(?array $when, \DateTimeZone $zone): string {
		if (isset($when['date']) && is_string($when['date'])) {
			return $when['date'];
		}
		if (isset($when['ts']) && is_int($when['ts'])) {
			return (new \DateTimeImmutable('@' . $when['ts']))->setTimezone($zone)->format('Y-m-d');
		}
		return '';
	}

	/**
	 * Drops sent marks older than a date. Only today's marks prevent a second
	 * notification; the day before is kept for recipients in other time zones.
	 *
	 * @param array $marks Mark => date (Y-m-d)
	 * @param string $oldest Oldest date to keep (Y-m-d)
	 * @return array
	 */
	public static function pruneMarks(array $marks, string $oldest): array {
		return array_filter($marks, fn ($date) => is_string($date) && $date >= $oldest);
	}

	/**
	 * The follow-up date of a task: the trigger of the reminder marked with
	 * X-TASKS-BOARD-FOLLOW-UP, otherwise the start date (rule before 1.4.0)
	 *
	 * @param Component $vtodo The task
	 * @return DateTime|null
	 */
	private static function followUpProperty(Component $vtodo): ?DateTime {
		foreach ($vtodo->select('VALARM') as $alarm) {
			if ($alarm instanceof Component && isset($alarm->{'X-TASKS-BOARD-FOLLOW-UP'}) && $alarm->TRIGGER instanceof DateTime) {
				return $alarm->TRIGGER;
			}
		}
		return $vtodo->DTSTART instanceof DateTime ? $vtodo->DTSTART : null;
	}

	/**
	 * Whether a task is neither completed nor cancelled
	 *
	 * @param Component $vtodo The task
	 * @return bool
	 */
	private static function isOpen(Component $vtodo): bool {
		$status = isset($vtodo->STATUS) ? strtoupper((string)$vtodo->STATUS) : '';
		return $status !== 'COMPLETED' && $status !== 'CANCELLED' && !isset($vtodo->COMPLETED);
	}

	/**
	 * Whether a task has a tag (case-insensitive)
	 *
	 * @param Component $vtodo The task
	 * @param string $name The tag
	 * @return bool
	 */
	private static function hasTag(Component $vtodo, string $name): bool {
		foreach ($vtodo->select('CATEGORIES') as $categories) {
			foreach ($categories->getParts() as $tag) {
				if (mb_strtolower(trim((string)$tag)) === mb_strtolower($name)) {
					return true;
				}
			}
		}
		return false;
	}
}
