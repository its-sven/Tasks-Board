<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use OCA\TasksBoard\AppInfo\Application;
use OCP\IConfig;

/**
 * The fixed tag list for everyone (app setting "tag_list", a JSON list set by administrators)
 */
final class TagList {
	public const CONFIG_KEY = 'tag_list';
	public const MAX_TAGS = 300;

	/**
	 * @return string The tag list as stored (JSON)
	 */
	public static function getJson(IConfig $config): string {
		return (string)$config->getAppValue(Application::APP_ID, self::CONFIG_KEY, '[]');
	}

	/**
	 * Saves the tag list
	 *
	 * @param array $tags The tags (other values are ignored)
	 * @return string[] The tag list as saved
	 */
	public static function set(IConfig $config, array $tags): array {
		$list = self::normalize($tags);
		$config->setAppValue(Application::APP_ID, self::CONFIG_KEY, json_encode($list, JSON_UNESCAPED_UNICODE));
		return $list;
	}

	/**
	 * Cleans a tag list: strings only, each cleaned like the waiting tag, no empty
	 * ones, no duplicates (ignoring case), at most MAX_TAGS
	 *
	 * @param array $tags The tags
	 * @return string[]
	 */
	public static function normalize(array $tags): array {
		$list = [];
		$seen = [];
		foreach ($tags as $tag) {
			if (!is_string($tag)) {
				continue;
			}
			$tag = WaitingTag::normalize($tag);
			$key = mb_strtolower($tag);
			if ($tag === '' || isset($seen[$key])) {
				continue;
			}
			$seen[$key] = true;
			$list[] = $tag;
			if (count($list) >= self::MAX_TAGS) {
				break;
			}
		}
		return $list;
	}
}
