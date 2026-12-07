<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\BackgroundJob;

use OCA\TasksBoard\Service\ReminderService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;
use Psr\Log\LoggerInterface;

/**
 * Hourly: reminds of follow-ups and tasks that are due today.
 * Each task is notified once per date (see ReminderService).
 */
class FollowUpJob extends TimedJob {
	public function __construct(
		ITimeFactory $time,
		private ReminderService $reminders,
		private LoggerInterface $logger,
	) {
		parent::__construct($time);
		$this->setInterval(3600);
		$this->setTimeSensitivity(self::TIME_SENSITIVE);
	}

	protected function run($argument): void {
		if (!$this->reminders->isEnabled()) {
			return;
		}
		$start = microtime(true);
		try {
			$stats = $this->reminders->run();
		} catch (\Throwable $e) {
			$this->logger->error('Reminders failed: ' . $e->getMessage(), ['app' => 'tasks_board', 'exception' => $e]);
			return;
		}
		$message = sprintf(
			'Reminders: %d tasks checked, %d read, %d skipped, %d sent in %.1f s%s',
			$stats['tasks'],
			$stats['read'],
			$stats['skipped'],
			$stats['sent'],
			microtime(true) - $start,
			!empty($stats['stopped']) ? ' (time is up, the next run goes on from there)' : '',
		);
		if ($stats['sent'] > 0 || !empty($stats['stopped'])) {
			$this->logger->info($message, ['app' => 'tasks_board']);
		} else {
			$this->logger->debug($message, ['app' => 'tasks_board']);
		}
	}
}
