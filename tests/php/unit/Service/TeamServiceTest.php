<?php
/**
 * SPDX-FileCopyrightText: 2026 Sven Würth
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\TasksBoard\Tests\Unit\Service;

use OCA\TasksBoard\Service\TeamService;
use OCP\App\IAppManager;
use OCP\IUser;
use PHPUnit\Framework\TestCase;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

class TeamServiceTest extends TestCase {
	public function testWithoutTheAppNobodyIsInATeam(): void {
		$apps = $this->createMock(IAppManager::class);
		$apps->method('isEnabledForUser')->willReturn(false);
		$apps->method('isInstalled')->willReturn(false);
		$container = $this->createMock(ContainerInterface::class);
		$container->expects($this->never())->method('get');
		$service = new TeamService($apps, $container, $this->createMock(LoggerInterface::class));
		$this->assertSame([], $service->getTeamIds($this->createMock(IUser::class)));
		$this->assertSame([], $service->getUserIds('t1'));
	}

	public function testAFailingAppGivesNobodyAccess(): void {
		$apps = $this->createMock(IAppManager::class);
		$apps->method('isEnabledForUser')->willReturn(true);
		$apps->method('isInstalled')->willReturn(true);
		$container = $this->createMock(ContainerInterface::class);
		$container->method('get')->willThrowException(new \Error('Class not found'));
		$service = new TeamService($apps, $container, $this->createMock(LoggerInterface::class));
		$this->assertSame([], $service->getTeamIds($this->createMock(IUser::class)));
		$this->assertSame([], $service->getUserIds('t1'));
	}
}
