<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Teams;

use OCA\TasksBoard\AppInfo\Application;
use OCA\TasksBoard\Service\AssignmentService;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;
use OCP\IURLGenerator;
use OCP\IUserSession;
use OCP\Teams\ITeamResourceProvider;
use OCP\Teams\TeamResource;

/**
 * The task lists shared with a team, shown in the workspace of the team.
 * A resource id is the id of the calendar.
 */
class TaskListTeamResourceProvider implements ITeamResourceProvider {
	private const TEAM_PREFIX = 'principals/circles/';
	/** Access value of oc_dav_shares for "removed for myself" (see OCA\DAV\DAV\Sharing\Backend) */
	private const ACCESS_UNSHARED = 5;
	private const DEFAULT_COLOR = '#0082c9';

	public function __construct(
		private IDBConnection $db,
		private IURLGenerator $urlGenerator,
		private IUserSession $userSession,
		private AssignmentService $assignments,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return 'Tasks Board';
	}

	public function getIconSvg(): string {
		return (string)file_get_contents(__DIR__ . '/../../img/app-dark.svg');
	}

	/**
	 * The lists of the team the current user can open, each with the address it
	 * has for this user
	 *
	 * @return TeamResource[]
	 */
	public function getSharedWith(string $teamId): array {
		$userId = $this->userSession->getUser()?->getUID();
		$resources = [];
		foreach ($this->lists($teamId) as $list) {
			if ($userId !== null && !$this->assignments->isMember($list, $userId)) {
				continue;
			}
			$url = $this->urlGenerator->linkToRouteAbsolute(Application::APP_ID . '.page.index');
			// A shared list has another address than for its owner. Without a user: the app itself.
			if ($userId !== null) {
				$calendarId = $userId === $list['owner'] ? $list['uri'] : $list['uri'] . '_shared_by_' . $list['owner'];
				$url .= 'calendars/' . rawurlencode($calendarId);
			}
			$resources[] = new TeamResource($this, (string)$list['id'], $list['displayName'], $url, self::colorIcon($list['color']));
		}
		usort($resources, fn (TeamResource $a, TeamResource $b): int => strnatcasecmp($a->getLabel(), $b->getLabel()));
		return $resources;
	}

	public function isSharedWithTeam(string $teamId, string $resourceId): bool {
		foreach ($this->lists($teamId) as $list) {
			if ((string)$list['id'] === $resourceId) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The teams a list is shared with. A logged in user only learns this for
	 * lists they can open themselves.
	 *
	 * @return string[] Team ids
	 */
	public function getTeamsForResource(string $resourceId): array {
		if (!ctype_digit($resourceId)) {
			return [];
		}
		$qb = $this->select();
		$qb->andWhere($qb->expr()->eq('c.id', $qb->createNamedParameter((int)$resourceId)));
		$userId = $this->userSession->getUser()?->getUID();
		$teams = [];
		foreach ($this->rows($qb) as $row) {
			$principal = (string)$row['shareprincipal'];
			if (str_starts_with($principal, self::TEAM_PREFIX) && self::isTaskList($row)) {
				$teams[] = rawurldecode(substr($principal, strlen(self::TEAM_PREFIX)));
			}
		}
		if ($teams !== [] && $userId !== null) {
			$owner = substr((string)$row['principaluri'], strlen('principals/users/'));
			if (!$this->assignments->isMember(['id' => (int)$resourceId, 'owner' => $owner], $userId)) {
				return [];
			}
		}
		return array_values(array_unique($teams));
	}

	/**
	 * A dot in the colour of the list. The colour is text set by users, so only
	 * hex values get into the image.
	 */
	public static function colorIcon(string $color): string {
		if (preg_match('/^#(?:[0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/D', $color) !== 1) {
			$color = self::DEFAULT_COLOR;
		}
		return '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="' . $color . '"/></svg>';
	}

	/**
	 * Task lists shared with a team: calendars of users that can hold tasks and
	 * are not in the trash bin
	 *
	 * @return list<array{id: int, owner: string, uri: string, displayName: string, color: string}>
	 */
	private function lists(string $teamId): array {
		$qb = $this->select();
		$qb->andWhere($qb->expr()->eq('s.principaluri', $qb->createNamedParameter(self::TEAM_PREFIX . urlencode($teamId))));
		$lists = [];
		foreach ($this->rows($qb) as $row) {
			$principal = (string)$row['principaluri'];
			if (!str_starts_with($principal, 'principals/users/') || !self::isTaskList($row)) {
				continue;
			}
			$lists[] = [
				'id' => (int)$row['id'],
				'owner' => substr($principal, strlen('principals/users/')),
				'uri' => (string)$row['uri'],
				'displayName' => (string)($row['displayname'] ?? '') !== '' ? (string)$row['displayname'] : (string)$row['uri'],
				'color' => (string)($row['calendarcolor'] ?? ''),
			];
		}
		return $lists;
	}

	private function select(): IQueryBuilder {
		$qb = $this->db->getQueryBuilder();
		$qb->select('c.id', 'c.principaluri', 'c.uri', 'c.displayname', 'c.calendarcolor', 'c.components')
			->selectAlias('s.principaluri', 'shareprincipal')
			->from('dav_shares', 's')
			->innerJoin('s', 'calendars', 'c', $qb->expr()->eq('s.resourceid', 'c.id'))
			->where($qb->expr()->eq('s.type', $qb->createNamedParameter('calendar')))
			->andWhere($qb->expr()->neq('s.access', $qb->createNamedParameter(self::ACCESS_UNSHARED)))
			->andWhere($qb->expr()->isNull('c.deleted_at'));
		return $qb;
	}

	private function rows(IQueryBuilder $qb): array {
		$result = $qb->executeQuery();
		$rows = $result->fetchAll();
		$result->closeCursor();
		return $rows;
	}

	private static function isTaskList(array $row): bool {
		return in_array('VTODO', explode(',', (string)($row['components'] ?? '')), true);
	}
}
