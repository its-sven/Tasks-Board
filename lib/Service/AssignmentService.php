<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use OCA\TasksBoard\AppInfo\Application;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\IGroupManager;
use OCP\IUserManager;
use OCP\Notification\IManager as INotificationManager;
use Sabre\VObject\Component;
use Sabre\VObject\Reader;

/**
 * Assignment of tasks to persons.
 *
 * A task is assigned by an ATTENDEE with the parameter X-NC-USERID (and
 * X-TASKS-BOARD-ASSIGNED-BY for the person who assigned it). The app writes these via
 * CalDAV. This service only reads: who may be assigned (everyone with access to
 * the list) and whether a notification is justified by the stored task.
 */
class AssignmentService {
	/** Access values of oc_dav_shares (see OCA\DAV\DAV\Sharing\Backend) */
	private const ACCESS_UNSHARED = 5;

	public function __construct(
		private IDBConnection $db,
		private IUserManager $userManager,
		private IGroupManager $groupManager,
		private IConfig $config,
		private INotificationManager $notificationManager,
	) {
	}

	/**
	 * Resolves a list id as used in the app URL (last part of the CalDAV URL)
	 * for a user and checks that the user has access to the list.
	 *
	 * @param string $userId The user
	 * @param string $calendarId "<uri>" for own lists, "<uri>_shared_by_<owner>" for shared ones
	 * @return array{id: int, owner: string, uri: string, displayName: string}|null
	 */
	public function resolveCalendar(string $userId, string $calendarId): ?array {
		$owner = $userId;
		$uri = $calendarId;
		$pos = strrpos($calendarId, '_shared_by_');
		if ($pos !== false) {
			$uri = substr($calendarId, 0, $pos);
			$owner = substr($calendarId, $pos + strlen('_shared_by_'));
		}
		if ($uri === '' || $owner === '') {
			return null;
		}

		$qb = $this->db->getQueryBuilder();
		$qb->select('id', 'displayname')
			->from('calendars')
			->where($qb->expr()->eq('principaluri', $qb->createNamedParameter('principals/users/' . $owner)))
			->andWhere($qb->expr()->eq('uri', $qb->createNamedParameter($uri)))
			->andWhere($qb->expr()->isNull('deleted_at'));
		$result = $qb->executeQuery();
		$row = $result->fetch();
		$result->closeCursor();
		if (!$row) {
			return null;
		}

		$calendar = [
			'id' => (int)$row['id'],
			'owner' => $owner,
			'uri' => $uri,
			'displayName' => (string)$row['displayname'],
		];
		if ($owner !== $userId && !$this->isMember($calendar, $userId)) {
			return null;
		}
		return $calendar;
	}

	/**
	 * Users with access to a list: the owner and everyone it is shared with
	 * (directly or through a group). Disabled users are left out.
	 *
	 * @param array $calendar As returned by resolveCalendar()
	 * @return string[] User ids
	 */
	public function getMemberIds(array $calendar): array {
		$shares = self::parseShares($this->shareRows($calendar['id']));
		$ids = [$calendar['owner'] => true] + $shares['users'];
		foreach ($shares['groups'] as $groupId) {
			$group = $this->groupManager->get($groupId);
			if ($group === null) {
				continue;
			}
			foreach ($group->getUsers() as $user) {
				if (!isset($shares['unshared'][$user->getUID()])) {
					$ids[$user->getUID()] = true;
				}
			}
		}

		$members = [];
		foreach (array_keys($ids) as $id) {
			$user = $this->userManager->get((string)$id);
			if ($user !== null && $user->isEnabled()) {
				$members[] = $user->getUID();
			}
		}
		return $members;
	}

	/**
	 * Whether a user has access to a list (same rules as getMemberIds(), but
	 * checks group shares with isInGroup() instead of listing all members)
	 *
	 * @param array $calendar As returned by resolveCalendar()
	 * @param string $userId The user
	 * @return bool
	 */
	public function isMember(array $calendar, string $userId): bool {
		$user = $this->userManager->get($userId);
		if ($user === null || !$user->isEnabled()) {
			return false;
		}
		if ($userId === $calendar['owner']) {
			return true;
		}

		$shares = self::parseShares($this->shareRows($calendar['id']));
		if (isset($shares['users'][$userId])) {
			return true;
		}
		if (isset($shares['unshared'][$userId])) {
			return false;
		}
		foreach ($shares['groups'] as $groupId) {
			if ($this->groupManager->isInGroup($userId, $groupId)) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The shares of a list (rows of oc_dav_shares)
	 *
	 * @param int $calendarId Id of the list
	 * @return array[] Rows with principaluri and access
	 */
	private function shareRows(int $calendarId): array {
		$qb = $this->db->getQueryBuilder();
		$qb->select('principaluri', 'access')
			->from('dav_shares')
			->where($qb->expr()->eq('resourceid', $qb->createNamedParameter($calendarId)))
			->andWhere($qb->expr()->eq('type', $qb->createNamedParameter('calendar')));
		$result = $qb->executeQuery();
		$rows = $result->fetchAll();
		$result->closeCursor();
		return $rows;
	}

	/**
	 * Who a list is shared with: users, groups, and users who removed a group share
	 * for themselves (they keep no access through the group)
	 *
	 * @param array[] $rows Rows of oc_dav_shares (principaluri, access)
	 * @return array{users: array<string, bool>, unshared: array<string, bool>, groups: string[]}
	 */
	public static function parseShares(array $rows): array {
		$shares = ['users' => [], 'unshared' => [], 'groups' => []];
		foreach ($rows as $row) {
			$principal = (string)$row['principaluri'];
			if (str_starts_with($principal, 'principals/users/')) {
				$id = rawurldecode(substr($principal, strlen('principals/users/')));
				$shares[(int)$row['access'] === self::ACCESS_UNSHARED ? 'unshared' : 'users'][$id] = true;
			} elseif (str_starts_with($principal, 'principals/groups/')) {
				$shares['groups'][] = rawurldecode(substr($principal, strlen('principals/groups/')));
			}
		}
		return $shares;
	}

	/**
	 * The persons a task in this list can be assigned to
	 *
	 * @param array $calendar As returned by resolveCalendar()
	 * @return array List of ['uid', 'displayName', 'email']
	 */
	public function getAssignees(array $calendar): array {
		$people = [];
		foreach ($this->getMemberIds($calendar) as $id) {
			$user = $this->userManager->get($id);
			if ($user === null) {
				continue;
			}
			$people[] = [
				'uid' => $user->getUID(),
				'displayName' => $user->getDisplayName(),
				'email' => (string)($user->getEMailAddress() ?? ''),
			];
		}
		usort($people, fn ($a, $b) => strcasecmp($a['displayName'], $b['displayName']));
		return $people;
	}

	/**
	 * Reads a task as stored on the server
	 *
	 * @param array $calendar As returned by resolveCalendar()
	 * @param string $objectUri File name of the task (*.ics)
	 * @return Component|null The VTODO
	 */
	public function getTask(array $calendar, string $objectUri): ?Component {
		$qb = $this->db->getQueryBuilder();
		$qb->select('calendardata')
			->from('calendarobjects')
			->where($qb->expr()->eq('calendarid', $qb->createNamedParameter($calendar['id'])))
			->andWhere($qb->expr()->eq('uri', $qb->createNamedParameter($objectUri)))
			->andWhere($qb->expr()->eq('calendartype', $qb->createNamedParameter(0)))
			->andWhere($qb->expr()->isNull('deleted_at'));
		$result = $qb->executeQuery();
		$data = $result->fetchOne();
		$result->closeCursor();
		if ($data === false || $data === null) {
			return null;
		}
		if (is_resource($data)) {
			$data = stream_get_contents($data);
		}
		try {
			$vcalendar = Reader::read((string)$data);
		} catch (\Throwable $e) {
			return null;
		}
		$vtodo = $vcalendar->VTODO ?? null;
		return $vtodo instanceof Component ? $vtodo : null;
	}

	/**
	 * The assigned person of a task
	 *
	 * @param Component $vtodo The task
	 * @return array{uid: string, assignedBy: string}|null
	 */
	public function readAssignee(Component $vtodo): ?array {
		foreach ($vtodo->select('ATTENDEE') as $attendee) {
			$uid = isset($attendee['X-NC-USERID']) ? (string)$attendee['X-NC-USERID'] : '';
			if ($uid !== '') {
				return [
					'uid' => $uid,
					'assignedBy' => isset($attendee['X-TASKS-BOARD-ASSIGNED-BY']) ? (string)$attendee['X-TASKS-BOARD-ASSIGNED-BY'] : '',
				];
			}
		}
		return null;
	}

	/**
	 * Whether a user wants a kind of notification (Tasks Board preferences, default: yes)
	 *
	 * @param string $userId The user
	 * @param string $pref notifyAssigned or notifyCompleted
	 * @return bool
	 */
	public function wantsNotification(string $userId, string $pref): bool {
		return TbPrefs::isOn(TbPrefs::get($this->config, $userId), $pref);
	}

	/**
	 * Id for the notification object (max. 64 characters)
	 *
	 * @param array $calendar The list
	 * @param string $taskUid UID of the task
	 * @return string
	 */
	public function objectId(array $calendar, string $taskUid): string {
		$id = $calendar['id'] . ':' . $taskUid;
		return strlen($id) > 64 ? $calendar['id'] . ':' . md5($taskUid) : $id;
	}

	/**
	 * A comment of a task (COMMENT with X-TASKS-BOARD-ID, see src/tb/comments.js)
	 *
	 * @param Component $vtodo The task
	 * @param string $commentId The id of the comment
	 * @return array{author: string, text: string}|null
	 */
	public static function findComment(Component $vtodo, string $commentId): ?array {
		if ($commentId === '') {
			return null;
		}
		foreach ($vtodo->select('COMMENT') as $comment) {
			if (isset($comment['X-TASKS-BOARD-ID']) && (string)$comment['X-TASKS-BOARD-ID'] === $commentId) {
				return [
					'author' => isset($comment['X-TASKS-BOARD-AUTHOR']) ? (string)$comment['X-TASKS-BOARD-AUTHOR'] : '',
					'text' => (string)$comment->getValue(),
				];
			}
		}
		return null;
	}

	/**
	 * Who hears of a new comment: the assigned person and whoever assigned the task, not the author
	 *
	 * @param array{uid: string, assignedBy: string}|null $assignee The assigned person
	 * @param string $authorId The author of the comment
	 * @return string[] User ids
	 */
	public static function commentRecipients(?array $assignee, string $authorId): array {
		if ($assignee === null) {
			return [];
		}
		$recipients = array_filter([$assignee['uid'], $assignee['assignedBy']], fn (string $uid): bool => $uid !== '' && $uid !== $authorId);
		return array_values(array_unique($recipients));
	}

	/**
	 * The beginning of a comment for the notification: one line, without the
	 * common markdown marks (bold, code, links, lists, headings)
	 *
	 * @param string $text The comment
	 * @return string
	 */
	public static function commentExcerpt(string $text): string {
		$lines = [];
		foreach (preg_split('/\R/u', $text) ?: [] as $line) {
			$line = (string)preg_replace('/^\s*(?:>\s*)*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/u', '', $line);
			$line = (string)preg_replace('/!?\[([^\]]*)\]\([^)]*\)/u', '$1', $line);
			$line = str_replace(['**', '__', '~~', '`'], '', $line);
			$lines[] = $line;
		}
		$line = trim((string)preg_replace('/\s+/u', ' ', implode(' ', $lines)));
		return mb_strlen($line) > 160 ? rtrim(mb_substr($line, 0, 159)) . '…' : $line;
	}

	/**
	 * Sends a notification for a task if the stored task justifies it.
	 *
	 * - assigned:  the assignee gets a notification (unless they assigned themselves)
	 * - completed: whoever assigned the task gets a notification when someone else completed it
	 * - comment:   the assigned person and whoever assigned the task hear of a new comment
	 *              (the comment must be in the stored task, written by the actor)
	 *
	 * @param string $actorId The user who made the change
	 * @param string $type assigned, completed or comment
	 * @param string $calendarId List id as in the app URL (of the actor)
	 * @param string $objectUri File name of the task
	 * @param string $commentId The new comment (type comment)
	 * @return array{sent: bool, reason: string}
	 */
	public function notify(string $actorId, string $type, string $calendarId, string $objectUri, string $commentId = ''): array {
		if (!in_array($type, ['assigned', 'completed', 'comment'], true)) {
			return ['sent' => false, 'reason' => 'type'];
		}
		$calendar = $this->resolveCalendar($actorId, $calendarId);
		if ($calendar === null) {
			return ['sent' => false, 'reason' => 'calendar'];
		}
		$vtodo = $this->getTask($calendar, $objectUri);
		if ($vtodo === null) {
			return ['sent' => false, 'reason' => 'task'];
		}
		$assignee = $this->readAssignee($vtodo);
		$taskUid = (string)$vtodo->UID;
		$summary = isset($vtodo->SUMMARY) ? (string)$vtodo->SUMMARY : '';
		$objectId = $this->objectId($calendar, $taskUid);
		$params = [
			'actor' => $actorId,
			'summary' => mb_substr($summary, 0, 200),
			'owner' => $calendar['owner'],
			'calendarUri' => $calendar['uri'],
			'calendarName' => mb_substr($calendar['displayName'], 0, 100),
			'objectUri' => $objectUri,
		];

		if ($type === 'comment') {
			$comment = self::findComment($vtodo, $commentId);
			if ($comment === null || $comment['author'] !== $actorId) {
				return ['sent' => false, 'reason' => 'comment'];
			}
			$sent = 0;
			foreach (self::commentRecipients($assignee, $actorId) as $recipient) {
				if (!$this->isMember($calendar, $recipient) || !$this->wantsNotification($recipient, 'notifyComment')) {
					continue;
				}
				$notification = $this->notificationManager->createNotification();
				$notification->setApp(Application::APP_ID)
					->setUser($recipient)
					->setDateTime(new \DateTime())
					// The object id has at most 64 characters
					->setObject('comment', md5($objectId . '/' . $commentId))
					->setSubject('comment', $params + ['excerpt' => self::commentExcerpt($comment['text'])]);
				$this->notificationManager->notify($notification);
				$sent++;
			}
			return ['sent' => $sent > 0, 'reason' => $sent > 0 ? '' : 'nobody'];
		}

		if ($type === 'assigned') {
			// Older notifications about this task are obsolete (e.g. someone else was assigned before)
			$this->dismiss($objectId);
			if ($assignee === null) {
				return ['sent' => false, 'reason' => 'unassigned'];
			}
			$recipient = $assignee['uid'];
			$pref = 'notifyAssigned';
		} else {
			$status = isset($vtodo->STATUS) ? strtoupper((string)$vtodo->STATUS) : '';
			if ($status !== 'COMPLETED' || $assignee === null || $assignee['assignedBy'] === '') {
				return ['sent' => false, 'reason' => 'not completed or not assigned'];
			}
			$recipient = $assignee['assignedBy'];
			$pref = 'notifyCompleted';
			// The assignee does not need the "assigned" notification any more
			$this->dismiss($objectId, $assignee['uid']);
		}

		if ($recipient === $actorId) {
			return ['sent' => false, 'reason' => 'self'];
		}
		if (!$this->isMember($calendar, $recipient)) {
			return ['sent' => false, 'reason' => 'no access'];
		}
		if (!$this->wantsNotification($recipient, $pref)) {
			return ['sent' => false, 'reason' => 'preference'];
		}

		$notification = $this->notificationManager->createNotification();
		$notification->setApp(Application::APP_ID)
			->setUser($recipient)
			->setDateTime(new \DateTime())
			->setObject('task', $objectId)
			->setSubject($type, $params);
		$this->notificationManager->notify($notification);
		return ['sent' => true, 'reason' => ''];
	}

	/**
	 * Removes notifications about a task
	 *
	 * @param string $objectId The notification object id
	 * @param string|null $userId Only for this user (null: everyone)
	 */
	private function dismiss(string $objectId, ?string $userId = null): void {
		$notification = $this->notificationManager->createNotification();
		$notification->setApp(Application::APP_ID)->setObject('task', $objectId);
		if ($userId !== null) {
			$notification->setUser($userId);
		}
		$this->notificationManager->markProcessed($notification);
	}
}
