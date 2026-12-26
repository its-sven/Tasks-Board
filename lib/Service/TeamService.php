<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use OCA\Circles\CirclesManager;
use OCA\Circles\Model\Member;
use OCA\Circles\Model\Probes\CircleProbe;
use OCP\App\IAppManager;
use OCP\IUser;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

/**
 * Nextcloud Teams (app "circles").
 *
 * The app has no public API for members before Nextcloud 34, and the one there
 * needs a member of the team to ask. So its CirclesManager is used, like Deck
 * does. Without the app, or when it fails, nobody has access through a team.
 */
class TeamService {
	public function __construct(
		private IAppManager $appManager,
		private ContainerInterface $container,
		private LoggerInterface $logger,
	) {
	}

	/**
	 * The teams that give a user access to what is shared with them, by the same
	 * rule as the CalDAV server (member of the team, hidden teams left out)
	 *
	 * @param IUser $user The user
	 * @return string[] Team ids
	 */
	public function getTeamIds(IUser $user): array {
		if (!$this->appManager->isEnabledForUser('circles', $user)) {
			return [];
		}
		return $this->withCircles(function (CirclesManager $circles) use ($user): array {
			$circles->startSession($circles->getLocalFederatedUser($user->getUID()));
			$probe = new CircleProbe();
			$probe->mustBeMember();
			$probe->includePersonalCircles();
			$probe->filterHiddenCircles();
			return array_values(array_map(fn ($circle): string => $circle->getSingleId(), $circles->probeCircles($probe)));
		});
	}

	/**
	 * The local accounts in a team, also those who are in it through a group or
	 * another team. Only a candidate list: whether a team gives someone access
	 * is decided by getTeamIds().
	 *
	 * @param string $teamId The team
	 * @return string[] User ids
	 */
	public function getUserIds(string $teamId): array {
		// isEnabledForAnyone() only exists since Nextcloud 32
		if (!$this->appManager->isInstalled('circles')) {
			return [];
		}
		return $this->withCircles(function (CirclesManager $circles) use ($teamId): array {
			// The reminder job runs without a user, and the owner of a list need not be in the team
			$circles->startSuperSession();
			$ids = [];
			foreach ($circles->getCircle($teamId)->getInheritedMembers() as $member) {
				if ($member->getUserType() === Member::TYPE_USER && $member->isLocal() && $member->getLevel() >= Member::LEVEL_MEMBER) {
					$ids[$member->getUserId()] = $member->getUserId();
				}
			}
			return array_values($ids);
		});
	}

	/**
	 * @param callable(CirclesManager): string[] $read
	 * @return string[] Empty if the app does not answer
	 */
	private function withCircles(callable $read): array {
		$circles = null;
		try {
			$circles = $this->container->get(CirclesManager::class);
			return $read($circles);
		} catch (\Throwable $e) {
			$this->logger->debug('Could not read the team', ['exception' => $e, 'app' => 'tasks_board']);
			return [];
		} finally {
			// The next call must not inherit the user or the super session
			$circles?->stopSession();
		}
	}
}
