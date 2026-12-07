<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\TagList;
use PHPUnit\Framework\TestCase;

class TagListTest extends TestCase {
	public function testNormalize(): void {
		$this->assertSame(['Kunde A', 'intern'], TagList::normalize([' Kunde,A ', 'intern', 'INTERN', '', 7, null, ['x']]));
	}

	public function testLimit(): void {
		$tags = array_map(fn ($i) => 'tag ' . $i, range(1, 400));
		$this->assertCount(TagList::MAX_TAGS, TagList::normalize($tags));
	}
}
