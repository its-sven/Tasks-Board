<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Notification;

use OCA\TasksBoard\AppInfo\Application;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\Notification\INotification;
use OCP\Notification\INotifier;
use OCP\Notification\UnknownNotificationException;
use OCP\ServerVersion;

/**
 * Texts and links of the Tasks Board notifications (assigned, completed, comment, mention, follow-up, due today)
 */
class Notifier implements INotifier {
	/** Texts in German, French and English (English is used for all other languages) */
	private const TEXTS = [
		'de' => [
			'name' => 'Tasks Board',
			'assigned' => '{actor} hat dir eine Aufgabe zugewiesen: {task}',
			'completed' => '{actor} hat eine Aufgabe erledigt, die du zugewiesen hast: {task}',
			'completedShared' => '{actor} hat eine Aufgabe erledigt, die auch dir zugewiesen ist: {task}',
			'followup' => 'Wiedervorlage fällig: {task}',
			'due' => 'Heute fällig: {task}',
			'comment' => '{actor} hat eine Aufgabe kommentiert: {task}',
			'mention' => '{actor} hat dich in einem Kommentar erwähnt: {task}',
			'list' => 'Liste: {list}',
		],
		'fr' => [
			'name' => 'Tasks Board',
			'assigned' => '{actor} vous a attribué une tâche : {task}',
			'completed' => '{actor} a terminé une tâche que vous aviez attribuée : {task}',
			'completedShared' => '{actor} a terminé une tâche que vous partagez : {task}',
			'followup' => 'À relancer : {task}',
			'due' => 'Échéance aujourd’hui : {task}',
			'comment' => '{actor} a commenté une tâche : {task}',
			'mention' => '{actor} vous a mentionné dans un commentaire : {task}',
			'list' => 'Liste : {list}',
		],
		'en' => [
			'name' => 'Tasks Board',
			'assigned' => '{actor} assigned a task to you: {task}',
			'completed' => '{actor} completed a task you assigned: {task}',
			'completedShared' => '{actor} completed a task you share: {task}',
			'followup' => 'Follow-up due: {task}',
			'due' => 'Due today: {task}',
			'comment' => '{actor} commented on a task: {task}',
			'mention' => '{actor} mentioned you in a comment: {task}',
			'list' => 'List: {list}',
		],
	];

	public function __construct(
		private IURLGenerator $urlGenerator,
		private IUserManager $userManager,
		private ServerVersion $serverVersion,
	) {
	}

	/**
	 * Whether a link on the notification makes its push to the mobile apps loop forever
	 *
	 * The Notifications app of Nextcloud 34.0.6 and 35.0.3 puts links shorter than 128 characters
	 * into the push to the mobile apps, which may only have 200 bytes. With the link to a task there is
	 * no room left for the subject, and shortening it never ends (issue #1, fixed in
	 * nextcloud/notifications#3607 for 34.0.7 and 35.0.4).
	 *
	 * @param int[] $version Major, minor and patch version of Nextcloud
	 */
	public static function linkBreaksPush(array $version): bool {
		return in_array(array_slice($version, 0, 3), [[34, 0, 6], [35, 0, 3]], true);
	}

	protected function linkOnTaskName(): bool {
		return self::linkBreaksPush($this->serverVersion->getVersion());
	}

	public function getID(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return self::TEXTS['de']['name'];
	}

	public function prepare(INotification $notification, string $languageCode): INotification {
		if ($notification->getApp() !== Application::APP_ID) {
			throw new UnknownNotificationException();
		}
		$subject = $notification->getSubject();
		if (!in_array($subject, ['assigned', 'completed', 'comment', 'mention', 'followup', 'due'], true)) {
			throw new UnknownNotificationException();
		}
		$texts = self::TEXTS[substr($languageCode, 0, 2)] ?? self::TEXTS['en'];
		$params = $notification->getSubjectParameters();

		$actorId = (string)($params['actor'] ?? '');
		$actorName = $this->userManager->getDisplayName($actorId) ?? $actorId;
		$summary = (string)($params['summary'] ?? '');
		$richParams = [
			'task' => [
				'type' => 'highlight',
				'id' => (string)($params['objectUri'] ?? ''),
				'name' => $summary !== '' ? $summary : '…',
			],
		];

		// Link to the task, as the recipient sees the list (own or shared). Where a link on the
		// notification breaks the push to the mobile apps, the task name in the text carries it.
		$link = $this->taskLink($notification->getUser(), $params);
		if ($link !== '' && $this->linkOnTaskName()) {
			$richParams['task']['link'] = $link;
		} elseif ($link !== '') {
			$notification->setLink($link);
		}
		if (!in_array($subject, ['followup', 'due'], true)) {
			$richParams['actor'] = [
				'type' => 'user',
				'id' => $actorId,
				'name' => $actorName,
			];
		}
		// Someone completed a task that several persons share
		$text = $texts[$subject === 'completed' && !empty($params['shared']) ? 'completedShared' : $subject];
		$notification->setRichSubject($text, $richParams);
		$notification->setParsedSubject(str_replace(['{actor}', '{task}'], [$actorName, $richParams['task']['name']], $text));

		// The message: the beginning of the comment, then the list
		$lines = [];
		$excerpt = trim((string)($params['excerpt'] ?? ''));
		if (in_array($subject, ['comment', 'mention'], true) && $excerpt !== '') {
			$lines[] = $excerpt;
		}
		$listName = (string)($params['calendarName'] ?? '');
		if ($listName !== '') {
			$lines[] = str_replace('{list}', $listName, $texts['list']);
		}
		if ($lines !== []) {
			$notification->setParsedMessage(implode("\n", $lines));
		}

		$notification->setIcon($this->urlGenerator->getAbsoluteURL($this->urlGenerator->imagePath(Application::APP_ID, 'app-dark.svg')));
		return $notification;
	}

	/**
	 * Link to the task, as the recipient sees the list (own or shared)
	 *
	 * @param array $params Subject parameters of the notification
	 * @return string Empty without list or task
	 */
	private function taskLink(string $recipient, array $params): string {
		$owner = (string)($params['owner'] ?? '');
		$calendarUri = (string)($params['calendarUri'] ?? '');
		$objectUri = (string)($params['objectUri'] ?? '');
		if ($calendarUri === '' || $objectUri === '') {
			return '';
		}
		$calendarId = $recipient === $owner ? $calendarUri : $calendarUri . '_shared_by_' . $owner;
		return $this->urlGenerator->linkToRouteAbsolute(Application::APP_ID . '.page.index')
			. 'calendars/' . rawurlencode($calendarId) . '/tasks/' . rawurlencode($objectUri);
	}
}
