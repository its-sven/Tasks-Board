<?php
/**
 * Nextcloud - Tasks
 *
 * @author Raimund Schlüßler
 * @copyright 2019 Raimund Schlüßler <raimund.schluessler@mailbox.org>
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

namespace OCA\TasksBoard\AppInfo;

use OCA\TasksBoard\Dashboard\TasksWidget;
use OCA\TasksBoard\Listeners\BeforeTemplateRenderedListener;
use OCA\TasksBoard\Listeners\TaskClosedListener;
use OCA\TasksBoard\Notification\Notifier;
use OCA\TasksBoard\Teams\TaskListTeamResourceProvider;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;

class Application extends App implements IBootstrap {
	/** @var string */
	public const APP_ID = 'tasks_board';

	/**
	 * @param array $params
	 */
	public function __construct(array $params = []) {
		parent::__construct(self::APP_ID, $params);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerDashboardWidget(TasksWidget::class);

		$context->registerEventListener(BeforeTemplateRenderedEvent::class, BeforeTemplateRenderedListener::class);

		// Tasks Board: notifications for assigned and completed tasks
		$context->registerNotifierService(Notifier::class);

		// Tasks Board: lists shared with a team show up in the workspace of the team
		$context->registerTeamResourceProvider(TaskListTeamResourceProvider::class);

		// Tasks Board: remove the reminders of tasks that are closed or deleted, in any app.
		// Public events since Nextcloud 32, before in the DAV app; a name that does not exist is never dispatched.
		foreach (TaskClosedListener::EVENTS as $event) {
			$context->registerEventListener('OCP\\Calendar\\Events\\' . $event, TaskClosedListener::class);
			$context->registerEventListener('OCA\\DAV\\Events\\' . $event, TaskClosedListener::class);
		}
	}

	public function boot(IBootContext $context): void {
	}
}
