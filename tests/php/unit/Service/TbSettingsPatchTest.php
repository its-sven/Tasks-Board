<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\TbSettingsPatch;
use PHPUnit\Framework\TestCase;

class TbSettingsPatchTest extends TestCase {
	public function testPreferencesAreChangedValueByValue(): void {
		$stored = '{"notifyDue":false,"hiddenLists":["a","b"],"listStyle":"compact"}';
		$merged = TbSettingsPatch::merge($stored, '{"hiddenLists":["c"],"notifyAssigned":false,"listStyle":null}', 1);
		$this->assertSame('{"notifyDue":false,"hiddenLists":["c"],"notifyAssigned":false}', $merged);
	}

	public function testViewSettingsAreMergedPerList(): void {
		$stored = '{"*":{"mode":"board"},"list-a":{"cards":"all","boardLanes":"none"},"list-b":{"cards":"root"}}';
		$merged = TbSettingsPatch::merge($stored, '{"list-a":{"boardLanes":"priority","targetCalendarId":null},"*":{"mode":"table"}}', 2);
		$this->assertSame('{"*":{"mode":"table"},"list-a":{"cards":"all","boardLanes":"priority"},"list-b":{"cards":"root"}}', $merged);
	}

	public function testEmptyObjectsStayObjects(): void {
		$this->assertSame('{"list-a":{},"columns":[]}', TbSettingsPatch::merge('{}', '{"list-a":{},"columns":[]}', 2));
	}

	public function testNothingOrBrokenStoredValueStartsEmpty(): void {
		$this->assertSame('{"a":1}', TbSettingsPatch::merge('', '{"a":1}', 1));
		$this->assertSame('{"a":1}', TbSettingsPatch::merge('{broken', '{"a":1}', 1));
		$this->assertSame('{"a":1}', TbSettingsPatch::merge('[1,2]', '{"a":1}', 1));
	}

	public function testChangeMustBeAnObject(): void {
		$this->assertNull(TbSettingsPatch::merge('{}', '[1]', 1));
		$this->assertNull(TbSettingsPatch::merge('{}', 'null', 1));
		$this->assertNull(TbSettingsPatch::merge('{}', '{broken', 1));
	}

	public function testUnicodeAndSlashesAreKeptReadable(): void {
		$this->assertSame('{"name":"Büro/Team"}', TbSettingsPatch::merge('{}', '{"name":"Büro/Team"}', 1));
	}
}
