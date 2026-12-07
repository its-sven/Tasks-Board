<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\TbPrefs;
use PHPUnit\Framework\TestCase;

class TbPrefsTest extends TestCase {
	public function testParse(): void {
		$this->assertSame(['notifyDue' => false], TbPrefs::parse('{"notifyDue":false}'));
		$this->assertSame([], TbPrefs::parse(''));
		$this->assertSame([], TbPrefs::parse('{broken'));
		$this->assertSame([], TbPrefs::parse('"text"'));
	}

	public function testSwitchesAreOnUnlessTurnedOff(): void {
		$this->assertTrue(TbPrefs::isOn([], 'notifyAssigned'));
		$this->assertTrue(TbPrefs::isOn(['notifyAssigned' => true], 'notifyAssigned'));
		$this->assertTrue(TbPrefs::isOn(['notifyAssigned' => 0], 'notifyAssigned'));
		$this->assertFalse(TbPrefs::isOn(['notifyAssigned' => false], 'notifyAssigned'));
	}
}
