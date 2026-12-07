<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use OCA\TasksBoard\AppInfo\Application;
use OCP\IConfig;

/**
 * The Tasks Board preferences of a user (user setting "various_tbPrefs", a JSON object
 * written by the app: notifications, template list, opening from the Calendar app, …)
 */
final class TbPrefs {
	public const CONFIG_KEY = 'various_tbPrefs';

	/**
	 * @return array The preferences of a user (empty if none or broken)
	 */
	public static function get(IConfig $config, string $userId): array {
		return self::parse((string)$config->getUserValue($userId, Application::APP_ID, self::CONFIG_KEY, '{}'));
	}

	/**
	 * @return array The preferences from their JSON (empty if broken)
	 */
	public static function parse(string $json): array {
		$prefs = json_decode($json, true);
		return is_array($prefs) ? $prefs : [];
	}

	/**
	 * A switch that is on unless it is set to false (notifications, opening from the Calendar app)
	 */
	public static function isOn(array $prefs, string $key): bool {
		return !array_key_exists($key, $prefs) || $prefs[$key] !== false;
	}
}
