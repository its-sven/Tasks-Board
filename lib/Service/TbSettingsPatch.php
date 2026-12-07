<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Service;

/**
 * Merges a change into the stored preferences (various_tbPrefs) or view
 * settings (various_tbViews) of a user on the server. Two open windows then
 * do not overwrite each other's settings with their whole, older copy.
 */
final class TbSettingsPatch {
	/**
	 * Settings that are changed this way and how deep a change is merged:
	 * preferences value by value, view settings per list or collection
	 */
	public const DEPTHS = [
		'tbPrefs' => 1,
		'tbViews' => 2,
	];

	/**
	 * @param string $stored The stored JSON object ('{}' if none)
	 * @param string $patch The changed values as a JSON object; null removes a value
	 * @param int $depth 1: values are replaced, 2: objects one level down are merged
	 * @return string|null The merged settings as JSON, null if the change is no JSON object
	 */
	public static function merge(string $stored, string $patch, int $depth): ?string {
		$change = json_decode($patch);
		if (!($change instanceof \stdClass)) {
			return null;
		}
		$base = json_decode($stored);
		if (!($base instanceof \stdClass)) {
			$base = new \stdClass();
		}
		self::apply($base, $change, $depth);
		$json = json_encode($base, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
		return $json === false ? null : $json;
	}

	private static function apply(\stdClass $base, \stdClass $change, int $depth): void {
		foreach (get_object_vars($change) as $key => $value) {
			$key = (string)$key;
			if ($key === '') {
				continue;
			}
			if ($value === null) {
				unset($base->{$key});
			} elseif ($depth > 1 && $value instanceof \stdClass && isset($base->{$key}) && $base->{$key} instanceof \stdClass) {
				self::apply($base->{$key}, $value, $depth - 1);
			} else {
				$base->{$key} = $value;
			}
		}
	}
}
