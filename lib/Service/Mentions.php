<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

use Sabre\VObject\Property;

/**
 * The persons mentioned in a comment, as src/tb/mentions.js stores them:
 * X-TASKS-BOARD-MENTIONS=<user id>=<name as written> … (both percent-encoded)
 * on the COMMENT property, with "@Name" in its text.
 */
final class Mentions {
	public const PARAMETER = 'X-TASKS-BOARD-MENTIONS';

	/**
	 * @param Property $comment A COMMENT of a task
	 * @return string[] User ids whose name is still in the text, each once.
	 *                  Who of them has access to the list has to be checked.
	 */
	public static function read(Property $comment): array {
		if (!isset($comment[self::PARAMETER])) {
			return [];
		}
		$text = (string)$comment->getValue();
		$uids = [];
		foreach (explode(' ', (string)$comment[self::PARAMETER]) as $entry) {
			$parts = explode('=', $entry);
			if (count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') {
				continue;
			}
			$uid = rawurldecode($parts[0]);
			if (str_contains($text, '@' . rawurldecode($parts[1]))) {
				$uids[$uid] = $uid;
			}
		}
		// Not array_keys(): a numeric user id would become an integer
		return array_values($uids);
	}
}
