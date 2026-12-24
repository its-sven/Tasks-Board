<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Controller;

use OCA\TasksBoard\Service\AssignmentService;
use OCA\TasksBoard\Service\TagList;
use OCA\TasksBoard\Service\TbSettingsPatch;
use OCA\TasksBoard\Service\WaitingTag;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IConfig;
use OCP\IRequest;

/**
 * API for the assignment of tasks, the settings of a user, the fixed tag list
 * and the waiting tag
 */
class BoardController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private AssignmentService $assignments,
		private IConfig $config,
		private ?string $userId,
	) {
		parent::__construct($appName, $request);
	}

	/**
	 * Persons a task of this list can be assigned to
	 *
	 * @param string $calendarId List id as in the app URL
	 */
	#[NoAdminRequired]
	public function assignees(string $calendarId): JSONResponse {
		if ($this->userId === null) {
			return new JSONResponse(['status' => 'error', 'message' => 'not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		$calendar = $this->assignments->resolveCalendar($this->userId, $calendarId);
		if ($calendar === null) {
			return new JSONResponse(['status' => 'error', 'message' => 'list not found'], Http::STATUS_NOT_FOUND);
		}
		return new JSONResponse(['status' => 'success', 'data' => $this->assignments->getAssignees($calendar)]);
	}

	/**
	 * Sends a notification after a task was assigned, completed or commented.
	 * The server checks the stored task, so nobody can send arbitrary notifications.
	 *
	 * @param string $type assigned, completed or comment
	 * @param string $calendarId List id as in the app URL
	 * @param string $taskUri File name of the task
	 * @param string $commentId Id of the new comment (type comment)
	 * @param string[]|null $persons Who is newly assigned (type assigned)
	 */
	#[NoAdminRequired]
	public function notify(string $type, string $calendarId, string $taskUri, string $commentId = '', ?array $persons = null): JSONResponse {
		if ($this->userId === null) {
			return new JSONResponse(['status' => 'error', 'message' => 'not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		return new JSONResponse(['status' => 'success', 'data' => $this->assignments->notify($this->userId, $type, $calendarId, $taskUri, $commentId, $persons === null ? null : array_filter($persons, 'is_string'))]);
	}

	/**
	 * Changes some preferences or view settings of the current user. The change is
	 * merged into what is stored (see TbSettingsPatch), the result goes back.
	 *
	 * @param string $type tbPrefs or tbViews
	 * @param mixed $patch The changed values as a JSON object
	 */
	#[NoAdminRequired]
	public function patchSetting(string $type, $patch = '{}'): JSONResponse {
		if ($this->userId === null) {
			return new JSONResponse(['status' => 'error', 'message' => 'not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		$depth = TbSettingsPatch::DEPTHS[$type] ?? 0;
		if ($depth === 0 || !is_string($patch)) {
			return new JSONResponse(['status' => 'error', 'message' => 'unknown setting or change'], Http::STATUS_BAD_REQUEST);
		}
		$key = 'various_' . $type;
		$stored = (string)$this->config->getUserValue($this->userId, $this->appName, $key, '{}');
		$merged = TbSettingsPatch::merge($stored, $patch, $depth);
		if ($merged === null) {
			return new JSONResponse(['status' => 'error', 'message' => 'the change must be a JSON object'], Http::STATUS_BAD_REQUEST);
		}
		$this->config->setUserValue($this->userId, $this->appName, $key, $merged);
		return new JSONResponse(['status' => 'success', 'data' => ['value' => $merged]]);
	}

	/**
	 * Saves the fixed tag list. No #[NoAdminRequired]: only administrators may do this.
	 *
	 * @param mixed $tags The tags (list of strings)
	 */
	public function setTagList($tags = []): JSONResponse {
		if (!is_array($tags)) {
			return new JSONResponse(['status' => 'error', 'message' => 'tags must be a list'], Http::STATUS_BAD_REQUEST);
		}
		return new JSONResponse(['status' => 'success', 'data' => TagList::set($this->config, $tags)]);
	}

	/**
	 * Saves the waiting tag. No #[NoAdminRequired]: only administrators may do this.
	 * An empty tag goes back to the default of the instance.
	 *
	 * @param mixed $tag The tag
	 */
	public function setWaitingTag($tag = ''): JSONResponse {
		if (!is_string($tag)) {
			return new JSONResponse(['status' => 'error', 'message' => 'tag must be a string'], Http::STATUS_BAD_REQUEST);
		}
		return new JSONResponse(['status' => 'success', 'data' => WaitingTag::set($this->config, $tag)]);
	}
}
