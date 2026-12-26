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
		private TeamService $teams,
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
	 * (directly, through a group or through a team). Disabled users are left out.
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
		foreach ($shares['teams'] as $teamId) {
			foreach ($this->teams->getUserIds($teamId) as $uid) {
				if (isset($ids[$uid]) || isset($shares['unshared'][$uid])) {
					continue;
				}
				// Same check as isMember(): nobody is listed who can not open the list
				$user = $this->userManager->get($uid);
				if ($user !== null && array_intersect($shares['teams'], $this->teams->getTeamIds($user)) !== []) {
					$ids[$uid] = true;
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
		return $shares['teams'] !== [] && array_intersect($shares['teams'], $this->teams->getTeamIds($user)) !== [];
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
	 * Who a list is shared with: users, groups, teams, and users who removed a group or
	 * team share for themselves (they keep no access through it)
	 *
	 * @param array[] $rows Rows of oc_dav_shares (principaluri, access)
	 * @return array{users: array<string, bool>, unshared: array<string, bool>, groups: string[], teams: string[]}
	 */
	public static function parseShares(array $rows): array {
		$shares = ['users' => [], 'unshared' => [], 'groups' => [], 'teams' => []];
		foreach ($rows as $row) {
			$principal = (string)$row['principaluri'];
			if (str_starts_with($principal, 'principals/users/')) {
				$id = rawurldecode(substr($principal, strlen('principals/users/')));
				$shares[(int)$row['access'] === self::ACCESS_UNSHARED ? 'unshared' : 'users'][$id] = true;
			} elseif (str_starts_with($principal, 'principals/groups/')) {
				$shares['groups'][] = rawurldecode(substr($principal, strlen('principals/groups/')));
			} elseif (str_starts_with($principal, 'principals/circles/')) {
				$shares['teams'][] = rawurldecode(substr($principal, strlen('principals/circles/')));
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
	 * The assigned persons of a task
	 *
	 * @param Component $vtodo The task
	 * @return list<array{uid: string, assignedBy: string}>
	 */
	public static function readAssignees(Component $vtodo): array {
		$assignees = [];
		foreach ($vtodo->select('ATTENDEE') as $attendee) {
			$uid = isset($attendee['X-NC-USERID']) ? (string)$attendee['X-NC-USERID'] : '';
			if ($uid !== '' && !isset($assignees[$uid])) {
				$assignees[$uid] = [
					'uid' => $uid,
					'assignedBy' => isset($attendee['X-TASKS-BOARD-ASSIGNED-BY']) ? (string)$attendee['X-TASKS-BOARD-ASSIGNED-BY'] : '',
				];
			}
		}
		return array_values($assignees);
	}

	/**
	 * Whether a user wants a kind of notification (Tasks Board preferences, default: yes)
	 *
	 * @param string $userId The user
	 * @param string $pref notifyAssigned, notifyCompleted, notifyCompletedShared, notifyComment or notifyMention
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
	 * @return array{author: string, text: string, mentions: string[]}|null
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
					'mentions' => Mentions::read($comment),
				];
			}
		}
		return null;
	}

	/**
	 * Who hears of a new comment: the assigned persons and whoever assigned the task, not the author
	 *
	 * @param list<array{uid: string, assignedBy: string}> $assignees The assigned persons
	 * @param string $authorId The author of the comment
	 * @return string[] User ids
	 */
	public static function commentRecipients(array $assignees, string $authorId): array {
		return self::others([...array_column($assignees, 'uid'), ...array_column($assignees, 'assignedBy')], $authorId);
	}

	/**
	 * Who hears that a task was completed: whoever assigned it and, if several
	 * persons share the task, all of them (same rule as completedRecipients() in
	 * src/tb/assignee.js), not the person who completed it
	 *
	 * @param list<array{uid: string, assignedBy: string}> $assignees The assigned persons
	 * @param string $actorId Who completed the task
	 * @return string[] User ids
	 */
	public static function completedRecipients(array $assignees, string $actorId): array {
		return self::others([
			...array_column($assignees, 'assignedBy'),
			...(count($assignees) > 1 ? array_column($assignees, 'uid') : []),
		], $actorId);
	}

	/**
	 * Who gets the notification about an assignment: the persons who are new. Without
	 * that information everyone who is assigned.
	 *
	 * @param list<array{uid: string, assignedBy: string}> $assignees The assigned persons
	 * @param string[]|null $persons The new persons (null: unknown)
	 * @param string $actorId Who assigned the task
	 * @return string[] User ids
	 */
	public static function assignedRecipients(array $assignees, ?array $persons, string $actorId): array {
		$uids = array_column($assignees, 'uid');
		return self::others($persons === null ? $uids : array_intersect($uids, $persons), $actorId);
	}

	/**
	 * @param string[] $uids User ids
	 * @param string $actorId This user is left out
	 * @return string[] Each user once
	 */
	private static function others(array $uids, string $actorId): array {
		return array_values(array_unique(array_filter($uids, fn (string $uid): bool => $uid !== '' && $uid !== $actorId)));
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
	 * - assigned:  the new assignees get a notification (unless they assigned themselves)
	 * - completed: whoever assigned or shares the task gets a notification when someone else completed it
	 * - comment:   the assigned persons and whoever assigned the task hear of a new comment
	 *              (the comment must be in the stored task, written by the actor). Who is mentioned
	 *              in it gets the mention notification instead, also without being assigned.
	 * - mention:   a changed comment: the persons who are newly mentioned in it
	 *
	 * @param string $actorId The user who made the change
	 * @param string $type assigned, completed, comment or mention
	 * @param string $calendarId List id as in the app URL (of the actor)
	 * @param string $objectUri File name of the task
	 * @param string $commentId The new or changed comment (types comment and mention)
	 * @param string[]|null $persons Who is newly assigned or mentioned (types assigned and mention)
	 * @return array{sent: bool, reason: string}
	 */
	public function notify(string $actorId, string $type, string $calendarId, string $objectUri, string $commentId = '', ?array $persons = null): array {
		if (!in_array($type, ['assigned', 'completed', 'comment', 'mention'], true)) {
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
		$assignees = self::readAssignees($vtodo);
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

		if ($type === 'comment' || $type === 'mention') {
			$comment = self::findComment($vtodo, $commentId);
			if ($comment === null || $comment['author'] !== $actorId) {
				return ['sent' => false, 'reason' => 'comment'];
			}
			$mentioned = $type === 'mention' ? array_intersect($comment['mentions'], $persons ?? []) : $comment['mentions'];
			$subjects = [];
			foreach ($mentioned as $uid) {
				if ($uid !== $actorId && $this->isMember($calendar, $uid) && $this->wantsNotification($uid, 'notifyMention')) {
					$subjects[$uid] = 'mention';
				}
			}
			if ($type === 'comment') {
				// Without the mention notification the comment notification, as without a mention
				foreach (self::commentRecipients($assignees, $actorId) as $uid) {
					if (!isset($subjects[$uid]) && $this->isMember($calendar, $uid) && $this->wantsNotification($uid, 'notifyComment')) {
						$subjects[$uid] = 'comment';
					}
				}
			}
			$excerpt = self::commentExcerpt($comment['text']);
			// The object id has at most 64 characters
			$commentObject = md5($objectId . '/' . $commentId);
			foreach ($subjects as $recipient => $subject) {
				$notification = $this->notificationManager->createNotification();
				$notification->setApp(Application::APP_ID)
					// A numeric user id is an integer as array key
					->setUser((string)$recipient)
					->setObject('comment', $commentObject);
				if ($type === 'mention') {
					// Replaces what this person already got about the comment
					$this->notificationManager->markProcessed($notification);
				}
				$notification->setDateTime(new \DateTime())
					->setSubject($subject, $params + ['excerpt' => $excerpt]);
				$this->notificationManager->notify($notification);
			}
			return ['sent' => $subjects !== [], 'reason' => $subjects !== [] ? '' : 'nobody'];
		}

		if ($type === 'assigned') {
			$uids = array_column($assignees, 'uid');
			if ($persons === null || $uids === []) {
				$this->dismiss($objectId);
			} else {
				// Older notifications are obsolete for everyone who is new or no longer assigned
				foreach ($this->getMemberIds($calendar) as $memberId) {
					if (in_array($memberId, $persons, true) || !in_array($memberId, $uids, true)) {
						$this->dismiss($objectId, $memberId);
					}
				}
			}
			if ($uids === []) {
				return ['sent' => false, 'reason' => 'unassigned'];
			}
			$recipients = self::assignedRecipients($assignees, $persons, $actorId);
			$pref = 'notifyAssigned';
		} else {
			$status = isset($vtodo->STATUS) ? strtoupper((string)$vtodo->STATUS) : '';
			if ($status !== 'COMPLETED' || $assignees === []) {
				return ['sent' => false, 'reason' => 'not completed or not assigned'];
			}
			$recipients = self::completedRecipients($assignees, $actorId);
			$pref = 'notifyCompleted';
			// The assignees do not need the "assigned" notification any more
			foreach ($assignees as $assignee) {
				$this->dismiss($objectId, $assignee['uid']);
			}
		}

		$reason = 'self';
		$sent = 0;
		foreach ($recipients as $recipient) {
			// Told only because they share the task, not because they assigned it
			$shared = $type === 'completed' && !in_array($recipient, array_column($assignees, 'assignedBy'), true);
			if (!$this->isMember($calendar, $recipient)) {
				$reason = 'no access';
				continue;
			}
			if (!$this->wantsNotification($recipient, $shared ? 'notifyCompletedShared' : $pref)) {
				$reason = 'preference';
				continue;
			}
			$notification = $this->notificationManager->createNotification();
			$notification->setApp(Application::APP_ID)
				->setUser($recipient)
				->setDateTime(new \DateTime())
				->setObject('task', $objectId)
				->setSubject($type, $params + ($type === 'completed' ? ['shared' => $shared] : []));
			$this->notificationManager->notify($notification);
			$sent++;
		}
		return ['sent' => $sent > 0, 'reason' => $sent > 0 ? '' : $reason];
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
