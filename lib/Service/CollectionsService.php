<?php
/**
 * Nextcloud - Tasks
 *
 * @author Raimund Schlüßler
 * @copyright 2018 Raimund Schlüßler <raimund.schluessler@mailbox.org>
 *
 * This library is free software; you can redistribute it and/or
 * modify it under the terms of the GNU AFFERO GENERAL PUBLIC LICENSE
 * License as published by the Free Software Foundation; either
 * version 3 of the License, or any later version.
 *
 * This library is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU AFFERO GENERAL PUBLIC LICENSE for more details.
 *
 * You should have received a copy of the GNU Affero General Public
 * License along with this library.  If not, see <http://www.gnu.org/licenses/>.
 *
 */

namespace OCA\TasksBoard\Service;

use OCP\IConfig;
use OCP\IL10N;

class CollectionsService {
	/**
	 * @var string
	 */
	private $userId;

	/**
	 * @var IL10N
	 */
	private $l10n;

	/**
	 * @var IConfig
	 */
	private $settings;

	/**
	 * @var string
	 */
	private $appName;

	/**
	 * @param string $userId
	 * @param IL10N $l10n
	 * @param IConfig $settings
	 * @param string $appName
	 */
	public function __construct(string $userId, IL10N $l10n, IConfig $settings, string $appName) {
		$this->userId = $userId;
		$this->l10n = $l10n;
		$this->settings = $settings;
		$this->appName = $appName;
	}

	/**
	 * Get all collections
	 *
	 * @return array
	 */
	public function getAll():array {
		$collections = [
			[
				'id' => "starred",
				'displayName' => (string)$this->l10n->t('Important'),
				'show' => 2,
				'icon' => 'Star'],
			// Tasks Board: tasks assigned to the current user
			[
				'id' => "assigned",
				'displayName' => $this->tbName(['de' => 'Mir zugewiesen', 'fr' => 'Mes tâches attribuées'], 'Assigned to me'),
				'show' => 2,
				'icon' => 'AccountCheckOutline'],
			// Tasks Board: follow-ups that are due and all waiting tasks
			[
				'id' => "followup",
				'displayName' => $this->tbName(['de' => 'Wiedervorlage fällig', 'fr' => 'À relancer'], 'Follow-up due'),
				'show' => 2,
				'icon' => 'BellAlertOutline'],
			[
				'id' => "waiting",
				'displayName' => $this->tbName(['de' => 'Wartet', 'fr' => 'En attente'], 'Waiting'),
				'show' => 2,
				'icon' => 'TimerSandEmpty'],
			[
				'id' => "today",
				'displayName' => (string)$this->l10n->t('Today'),
				'show' => 2,
				'icon' => 'CalendarToday'],
			[
				'id' => "week",
				'displayName' => (string)$this->l10n->t('Week'),
				'show' => 2,
				'icon' => 'CalendarWeek'],
			[
				'id' => "all",
				'displayName' => (string)$this->l10n->t('All'),
				'show' => 2,
				'icon' => 'CircleOutline'],
			[
				'id' => "current",
				'displayName' => (string)$this->l10n->t('Current'),
				'show' => 2,
				'icon' => 'TrendingUp'],
			// Tasks Board: named like the board column
			[
				'id' => "completed",
				'displayName' => $this->doneName(),
				'show' => 2,
				'icon' => 'Check']
		];
		foreach ($collections as $key => $collection) {
			$tmp = $this->settings->getUserValue($this->userId, $this->appName, 'show_'.$collection['id']);
			if (!in_array($tmp, ['0','1','2'])) {
				$this->settings->setUserValue($this->userId, $this->appName, 'show_'.$collection['id'], $collections[$key]['show']);
			} else {
				$collections[$key]['show'] = (int)$tmp;
			}
		}
		return $collections;
	}

	/**
	 * Tasks Board: name of a collection added by Tasks Board in the language of the user
	 *
	 * @param array<string, string> $names Names by language code
	 * @param string $default The English name, for all other languages
	 * @return string
	 */
	private function tbName(array $names, string $default):string {
		return $names[substr($this->l10n->getLanguageCode(), 0, 2)] ?? $default;
	}

	/**
	 * Tasks Board: name of the collection with the completed tasks, like the board column
	 *
	 * @return string
	 */
	private function doneName():string {
		$language = $this->l10n->getLanguageCode();
		if (str_starts_with($language, 'de')) {
			return 'Erledigt';
		}
		if (str_starts_with($language, 'en')) {
			return 'Done';
		}
		return (string)$this->l10n->t('Completed');
	}

	/**
	 * Set the visibility of a collection by collectionID
	 *
	 * @param string $collectionID
	 * @param int $visibility
	 * @return bool
	 */
	public function setVisibility(string $collectionID, int $visibility):bool {
		if (in_array($visibility, [0,1,2])) {
			$this->settings->setUserValue($this->userId, $this->appName, 'show_'.$collectionID, $visibility);
		}
		return true;
	}
}
