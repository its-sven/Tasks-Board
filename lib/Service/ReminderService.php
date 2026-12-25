<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use OCA\TasksBoard\AppInfo\Application;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IAppConfig;
use OCP\ICacheFactory;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\Notification\IManager as INotificationManager;
use Psr\Log\LoggerInterface;
use Sabre\VObject\Reader;

/**
 * Reminders for today (hourly job):
 *
 * - followup: tasks with the waiting tag whose follow-up date is today (the
 *             follow-up reminder, without it the start date as before 1.4.0)
 * - due:      open tasks whose due date is today
 *
 * The notification goes to the assigned person, otherwise to the owner of the
 * list, at the earliest at 6 o'clock in the time zone of that person. Each person
 * is notified once per task and date. Template lists are skipped.
 *
 * What a task holds for reminders (ReminderInfo) is kept in the distributed
 * cache per calendar object and ETag, so a task is only read again when it
 * changed. Each task gets its own time limit: if reading or notifying one task
 * hangs, PHP stops the run, and the shutdown handler logs the task and skips it
 * until it changes, so the other tasks still get their reminders.
 *
 * A run stops after a total time. The next run goes on from the task it got to
 * (app value reminders_cursor) and then from the first task up to there, so on
 * large instances every task still comes round, just an hour later.
 *
 * App settings (occ config:app:set tasks_board <key> --value=…):
 * - reminders:              "no" turns the reminders off
 * - reminders_task_seconds: CPU time limit per task (default 60)
 * - reminders_run_seconds:  time a run may take in total (default 600)
 */
class ReminderService {
	/** Version of the cached info, raise when ReminderInfo changes */
	private const CACHE_VERSION = 2;
	private const CACHE_TTL = 7 * 24 * 3600;
	/** Calendar objects per query */
	private const BLOCK = 500;
	/** Tasks whose data is read per query */
	private const READ_CHUNK = 50;
	/** Time a run may take in total (seconds), the job runs hourly */
	private const RUN_SECONDS = 600;

	/** @var array|null The task being read or notified (for the shutdown handler) */
	private ?array $current = null;
	/** @var array<string, string> Sent reminders: mark => date */
	private array $marks = [];
	/** @var array<int, string> Skipped tasks: calendar object id => ETag */
	private array $skip = [];
	/** @var string The sent marks as last saved */
	private string $savedMarks = '';
	/** @var int Id of the last task done in the current round (0: the next run starts from the beginning) */
	private int $cursor = 0;
	/** @var int The cursor as last saved */
	private int $savedCursor = 0;
	private bool $shutdownRegistered = false;

	public function __construct(
		private IDBConnection $db,
		private IConfig $config,
		private IAppConfig $appConfig,
		private ICacheFactory $cacheFactory,
		private INotificationManager $notificationManager,
		private AssignmentService $assignments,
		private LoggerInterface $logger,
	) {
	}

	/**
	 * Removes the due and follow-up reminders of a task for everyone,
	 * e.g. when it was completed, cancelled or deleted
	 *
	 * @param int $calendarId Id of the list
	 * @param string $taskUid UID of the task
	 */
	public function dismiss(int $calendarId, string $taskUid): void {
		$objectId = $this->assignments->objectId(['id' => $calendarId], $taskUid);
		foreach (['due', 'followup'] as $type) {
			$notification = $this->notificationManager->createNotification();
			$notification->setApp(Application::APP_ID)->setObject($type, $objectId);
			$this->notificationManager->markProcessed($notification);
		}
	}

	/**
	 * Whether the reminders are on (app setting "reminders", default yes)
	 *
	 * @return bool
	 */
	public function isEnabled(): bool {
		return $this->config->getAppValue(Application::APP_ID, 'reminders', 'yes') !== 'no';
	}

	/**
	 * Where a run goes: from the cursor to the last task, then from the first
	 * task up to the cursor
	 *
	 * @param int $cursor Id of the last task done in the current round (0: none)
	 * @return array<int, array{0: int, 1: int|null}> Passes of [after id, up to id or null]
	 */
	public static function passes(int $cursor): array {
		return $cursor > 0 ? [[$cursor, null], [0, $cursor]] : [[0, null]];
	}

	/**
	 * Sends today's reminders
	 *
	 * @return array{tasks: int, read: int, skipped: int, sent: int, stopped: bool} Counts of this run,
	 *                                                                             stopped: the time was up
	 */
	public function run(): array {
		$this->savedMarks = $this->appConfig->getValueString(Application::APP_ID, 'followup_sent', '{}', lazy: true);
		$this->marks = $this->loadJson('followup_sent');
		$this->skip = $this->loadJson('reminders_skip');
		$skipCount = count($this->skip);
		$waitingTag = WaitingTag::get($this->config);
		$tagKey = md5(mb_strtolower($waitingTag));
		$cache = $this->cacheFactory->createDistributed(Application::APP_ID . '-reminders');
		$taskSeconds = max(1, (int)$this->config->getAppValue(Application::APP_ID, 'reminders_task_seconds', '60'));
		$canLimit = function_exists('set_time_limit') && !str_contains((string)ini_get('disable_functions'), 'set_time_limit');
		$previousLimit = (int)ini_get('max_execution_time');
		$deadline = microtime(true) + max(1, (int)$this->config->getAppValue(Application::APP_ID, 'reminders_run_seconds', (string)self::RUN_SECONDS));
		$this->savedCursor = max(0, (int)$this->appConfig->getValueString(Application::APP_ID, 'reminders_cursor', '0', lazy: true));
		$this->cursor = $this->savedCursor;
		$this->registerShutdown();

		$memo = ['member' => [], 'template' => [], 'zone' => [], 'wants' => []];
		$stats = ['tasks' => 0, 'read' => 0, 'skipped' => 0, 'sent' => 0, 'stopped' => false];
		$seenSkipped = [];
		try {
			foreach (self::passes($this->cursor) as [$after, $upTo]) {
				do {
					if (microtime(true) >= $deadline) {
						$stats['stopped'] = true;
						break 2;
					}
					// Work between the tasks of a block counts towards the limit as well
					if ($canLimit) {
						@set_time_limit($taskSeconds);
					}
					$rows = $this->fetchBlock($after, $upTo);
					$ready = [];
					$missing = [];
					foreach ($rows as $row) {
						$id = (int)$row['id'];
						$after = $id;
						if (!str_starts_with((string)$row['principaluri'], 'principals/users/')) {
							continue;
						}
						$stats['tasks']++;
						$etag = (string)$row['etag'];
						if (isset($this->skip[$id])) {
							$seenSkipped[$id] = true;
							if ($this->skip[$id] === $etag) {
								$stats['skipped']++;
								continue;
							}
							// The task changed: try it again
							unset($this->skip[$id]);
						}
						$info = $cache->get('t' . $id);
						if (is_array($info) && ($info['v'] ?? 0) === self::CACHE_VERSION && ($info['etag'] ?? null) === $etag && ($info['tag'] ?? null) === $tagKey) {
							$ready[] = [$row, $info];
						} else {
							$missing[$id] = $row;
						}
					}

					// Read the tasks that are new or changed since the last run (a few at a time,
					// tasks can be large with attachments)
					foreach (array_chunk(array_keys($missing), self::READ_CHUNK) as $ids) {
						foreach ($this->fetchData($ids) as $id => $data) {
							$row = $missing[$id];
							$this->begin($row, 'read', $canLimit, $taskSeconds);
							$info = ['v' => self::CACHE_VERSION, 'etag' => (string)$row['etag'], 'tag' => $tagKey] + ReminderInfo::fromData($data, $waitingTag);
							$this->current = null;
							$cache->set('t' . $id, $info, self::CACHE_TTL);
							$stats['read']++;
							$ready[] = [$row, $info];
						}
					}

					// In the order of the ids, so the cursor says which tasks are done
					usort($ready, fn (array $a, array $b): int => (int)$a[0]['id'] <=> (int)$b[0]['id']);
					foreach ($ready as [$row, $info]) {
						if (microtime(true) >= $deadline) {
							$stats['stopped'] = true;
							break 3;
						}
						try {
							$stats['sent'] += $this->remind($row, $info, $memo, $canLimit, $taskSeconds);
						} catch (\Throwable $e) {
							$this->current = null;
							$this->logger->warning('Reminder for task ' . $row['uri'] . ' in list ' . $row['calendaruri'] . ' failed: ' . $e->getMessage(), ['app' => Application::APP_ID, 'exception' => $e]);
						}
						$this->cursor = (int)$row['id'];
					}
					$this->cursor = $after;
				} while (count($rows) === self::BLOCK);
			}

			if (!$stats['stopped']) {
				// The round is complete: the next run starts from the beginning, and
				// skipped tasks that no longer exist are forgotten
				$this->cursor = 0;
				$this->skip = array_intersect_key($this->skip, $seenSkipped);
			}
		} finally {
			$this->current = null;
			if ($canLimit) {
				@set_time_limit($previousLimit);
			}
			$this->save($skipCount);
		}
		return $stats;
	}

	/**
	 * Handler for the end of the PHP process: if a task was being read or
	 * notified, the process died there (time limit, memory). The task is logged
	 * and skipped until it changes.
	 *
	 * @internal Registered by run()
	 */
	public function onShutdown(): void {
		$task = $this->current;
		if ($task === null) {
			return;
		}
		$this->current = null;
		$error = error_get_last();
		$this->skip[$task['id']] = $task['etag'];
		try {
			$this->save(-1);
		} catch (\Throwable $e) {
			// Logged below anyway
		}
		$this->logger->error(sprintf(
			'Reminders stopped while %s task %s in list %s of %s (%s). The task is skipped until it changes.',
			$task['step'] === 'read' ? 'reading' : 'notifying',
			$task['uri'],
			$task['calendarUri'],
			$task['owner'],
			$error !== null ? $error['message'] . ' at ' . $error['file'] . ':' . $error['line'] : 'process ended',
		), ['app' => Application::APP_ID]);
	}

	/**
	 * Sends the reminders of one task that are due today
	 *
	 * @param array $row Calendar object row (see fetchBlock())
	 * @param array $info As returned by ReminderInfo
	 * @param array $memo Per-run cache of members, template lists, time zones and preferences
	 * @return int Number of notifications sent
	 */
	private function remind(array $row, array $info, array &$memo, bool $canLimit, int $taskSeconds): int {
		if (empty($info['open']) || (($info['due'] ?? null) === null && ($info['followUp'] ?? null) === null)) {
			return 0;
		}
		$principal = (string)$row['principaluri'];
		$calendar = [
			'id' => (int)$row['calendarid'],
			'owner' => substr($principal, strlen('principals/users/')),
			'uri' => (string)$row['calendaruri'],
			'displayName' => (string)$row['displayname'],
		];
		$recipients = [];
		foreach (is_array($info['assignees'] ?? null) ? $info['assignees'] : [] as $assignee) {
			$key = $calendar['id'] . '|' . $assignee;
			$memo['member'][$key] ??= $this->assignments->isMember($calendar, $assignee);
			if ($memo['member'][$key]) {
				$recipients[] = $assignee;
			}
		}
		$sent = 0;
		foreach ($recipients ?: [$calendar['owner']] as $index => $recipient) {
			$sent += $this->remindPerson($row, $info, $calendar, $recipient, $index === 0, $memo, $canLimit, $taskSeconds);
		}
		return $sent;
	}

	/**
	 * Sends the reminders of one task to one person
	 *
	 * @param array $row Calendar object row (see fetchBlock())
	 * @param array $info As returned by ReminderInfo
	 * @param array $calendar The list
	 * @param string $recipient The person
	 * @param bool $first Whether this is the first person, who the marks of earlier versions belong to
	 * @param array $memo Per-run cache, see remind()
	 * @return int Number of notifications sent
	 */
	private function remindPerson(array $row, array $info, array $calendar, string $recipient, bool $first, array &$memo, bool $canLimit, int $taskSeconds): int {
		$key = $calendar['id'] . '|' . $recipient;
		$memo['template'][$key] ??= $this->isTemplateList($calendar, $recipient);
		if ($memo['template'][$key]) {
			return 0;
		}

		// Dates in the time zone of the recipient, not before 6 o'clock
		if (!isset($memo['zone'][$recipient])) {
			$timezone = $this->config->getUserValue($recipient, 'core', 'timezone', date_default_timezone_get());
			try {
				$zone = new \DateTimeZone($timezone !== '' ? $timezone : 'UTC');
			} catch (\Throwable $e) {
				$zone = new \DateTimeZone('UTC');
			}
			$memo['zone'][$recipient] = $zone;
		}
		$zone = $memo['zone'][$recipient];
		$now = new \DateTimeImmutable('now', $zone);
		if ((int)$now->format('G') < 6) {
			return 0;
		}
		$today = $now->format('Y-m-d');
		$taskUid = (string)($info['uid'] ?? '');

		$reminders = [];
		if (($info['followUp'] ?? null) !== null) {
			$reminders[] = ['followup', $calendar['id'] . ':' . $taskUid, ReminderInfo::localDate($info['followUp'], $zone), 'notifyFollowUp'];
		}
		if (($info['due'] ?? null) !== null) {
			$reminders[] = ['due', 'due:' . $calendar['id'] . ':' . $taskUid, ReminderInfo::localDate($info['due'], $zone), 'notifyDue'];
		}
		$sent = 0;
		foreach ($reminders as [$type, $taskMark, $date, $pref]) {
			if ($date !== $today) {
				continue;
			}
			// Every person has a mark of their own, so it stays with them when others are removed
			$mark = $taskMark . '|' . $recipient;
			// Earlier versions kept one mark per task: it was sent to the first person
			if ($first && ($this->marks[$taskMark] ?? '') === $date) {
				$this->marks[$mark] = $date;
				unset($this->marks[$taskMark]);
			}
			if (($this->marks[$mark] ?? '') === $date) {
				continue;
			}
			$key = $recipient . '|' . $pref;
			$memo['wants'][$key] ??= $this->assignments->wantsNotification($recipient, $pref);
			if (!$memo['wants'][$key]) {
				continue;
			}
			$this->begin($row, 'notify', $canLimit, $taskSeconds);
			$notification = $this->notificationManager->createNotification();
			$notification->setApp(Application::APP_ID)
				->setUser($recipient)
				->setDateTime(new \DateTime())
				->setObject($type, $this->assignments->objectId($calendar, $taskUid))
				->setSubject($type, [
					'summary' => mb_substr($this->readSummary((int)$row['id']), 0, 200),
					'owner' => $calendar['owner'],
					'calendarUri' => $calendar['uri'],
					'calendarName' => mb_substr($calendar['displayName'], 0, 100),
					'objectUri' => (string)$row['uri'],
					'date' => $date,
				]);
			$this->notificationManager->notify($notification);
			$this->current = null;
			$this->marks[$mark] = $date;
			$sent++;
		}
		return $sent;
	}

	/**
	 * Marks a task as being processed and restarts its time limit
	 */
	private function begin(array $row, string $step, bool $canLimit, int $taskSeconds): void {
		$principal = (string)$row['principaluri'];
		$this->current = [
			'id' => (int)$row['id'],
			'etag' => (string)$row['etag'],
			'uri' => (string)$row['uri'],
			'calendarUri' => (string)$row['calendaruri'],
			'owner' => substr($principal, strlen('principals/users/')),
			'step' => $step,
		];
		if ($canLimit) {
			@set_time_limit($taskSeconds);
		}
	}

	/**
	 * Calendar objects (tasks of user calendars, without their data) after an id
	 *
	 * @param int $after Last id of the previous block
	 * @param int|null $upTo Last id to fetch, null for all
	 * @return array[]
	 */
	private function fetchBlock(int $after, ?int $upTo = null): array {
		$qb = $this->db->getQueryBuilder();
		$qb->select('co.id', 'co.etag', 'co.uri', 'co.calendarid', 'c.principaluri', 'c.uri AS calendaruri', 'c.displayname')
			->from('calendarobjects', 'co')
			->innerJoin('co', 'calendars', 'c', $qb->expr()->eq('c.id', 'co.calendarid'))
			->where($qb->expr()->gt('co.id', $qb->createNamedParameter($after, IQueryBuilder::PARAM_INT)))
			->andWhere($qb->expr()->eq('co.componenttype', $qb->createNamedParameter('VTODO')))
			->andWhere($qb->expr()->eq('co.calendartype', $qb->createNamedParameter(0, IQueryBuilder::PARAM_INT)))
			->andWhere($qb->expr()->isNull('co.deleted_at'))
			->andWhere($qb->expr()->isNull('c.deleted_at'))
			->orderBy('co.id')
			->setMaxResults(self::BLOCK);
		if ($upTo !== null) {
			$qb->andWhere($qb->expr()->lte('co.id', $qb->createNamedParameter($upTo, IQueryBuilder::PARAM_INT)));
		}
		$result = $qb->executeQuery();
		$rows = $result->fetchAll();
		$result->closeCursor();
		return $rows;
	}

	/**
	 * iCalendar data of calendar objects
	 *
	 * @param int[] $ids Calendar object ids
	 * @return array<int, string> id => data
	 */
	private function fetchData(array $ids): array {
		if ($ids === []) {
			return [];
		}
		$qb = $this->db->getQueryBuilder();
		$qb->select('id', 'calendardata')
			->from('calendarobjects')
			->where($qb->expr()->in('id', $qb->createNamedParameter($ids, IQueryBuilder::PARAM_INT_ARRAY)));
		$result = $qb->executeQuery();
		$data = [];
		while ($row = $result->fetch()) {
			$value = $row['calendardata'];
			// PostgreSQL returns blobs as streams
			$data[(int)$row['id']] = is_resource($value) ? (string)stream_get_contents($value) : (string)$value;
		}
		$result->closeCursor();
		// In the order of the ids
		$ordered = [];
		foreach ($ids as $id) {
			if (isset($data[$id])) {
				$ordered[$id] = $data[$id];
			}
		}
		return $ordered;
	}

	/**
	 * The title of a task for the notification
	 *
	 * @param int $id Calendar object id
	 * @return string
	 */
	private function readSummary(int $id): string {
		$data = $this->fetchData([$id])[$id] ?? '';
		try {
			$vtodo = Reader::read($data)->VTODO ?? null;
		} catch (\Throwable $e) {
			return '';
		}
		return isset($vtodo->SUMMARY) ? (string)$vtodo->SUMMARY : '';
	}

	/**
	 * Whether a list is the template list of its owner or of the recipient.
	 * Without a setting the list named "Vorlagen" (or "Templates") is the template list.
	 *
	 * @param array $calendar The list
	 * @param string $recipient The recipient of the notification
	 * @return bool
	 */
	private function isTemplateList(array $calendar, string $recipient): bool {
		$checks = [[$calendar['owner'], $calendar['uri']]];
		if ($recipient !== $calendar['owner']) {
			$checks[] = [$recipient, $calendar['uri'] . '_shared_by_' . $calendar['owner']];
		}
		foreach ($checks as [$userId, $calendarId]) {
			$templateId = (string)(TbPrefs::get($this->config, $userId)['templateCalendarId'] ?? '');
			if ($templateId !== '') {
				if ($templateId === $calendarId) {
					return true;
				}
			} elseif (in_array(mb_strtolower(trim($calendar['displayName'])), ['vorlagen', 'templates'], true)) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Registers the shutdown handler once per process
	 */
	private function registerShutdown(): void {
		if (!$this->shutdownRegistered) {
			register_shutdown_function([$this, 'onShutdown']);
			$this->shutdownRegistered = true;
		}
	}

	/**
	 * Reads an app setting holding a JSON object (lazy: only loaded when needed)
	 */
	private function loadJson(string $key): array {
		$value = json_decode($this->appConfig->getValueString(Application::APP_ID, $key, '{}', lazy: true), true);
		return is_array($value) ? $value : [];
	}

	/**
	 * Saves the sent marks (only today's and yesterday's), the skipped tasks and
	 * where the run got to
	 *
	 * @param int $skipCount Number of skipped tasks when the run started (-1: always save)
	 */
	private function save(int $skipCount): void {
		$this->marks = ReminderInfo::pruneMarks($this->marks, (new \DateTimeImmutable('-2 days'))->format('Y-m-d'));
		$marks = json_encode($this->marks === [] ? new \stdClass() : $this->marks);
		if ($marks !== $this->savedMarks) {
			$this->appConfig->setValueString(Application::APP_ID, 'followup_sent', $marks, lazy: true);
			$this->savedMarks = $marks;
		}
		if ($this->skip === []) {
			if ($skipCount !== 0) {
				$this->appConfig->deleteKey(Application::APP_ID, 'reminders_skip');
			}
		} else {
			$this->appConfig->setValueString(Application::APP_ID, 'reminders_skip', json_encode($this->skip), lazy: true);
		}
		if ($this->cursor !== $this->savedCursor) {
			if ($this->cursor === 0) {
				$this->appConfig->deleteKey(Application::APP_ID, 'reminders_cursor');
			} else {
				$this->appConfig->setValueString(Application::APP_ID, 'reminders_cursor', (string)$this->cursor, lazy: true);
			}
			$this->savedCursor = $this->cursor;
		}
	}
}
