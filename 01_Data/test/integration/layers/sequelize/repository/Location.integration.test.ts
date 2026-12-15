// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import type { Sequelize } from 'sequelize-typescript';
import type { BootstrapConfig } from '@citrineos/base';
import { ConnectorStatusEnum, DEFAULT_TENANT_ID } from '@citrineos/base';
import {
  ChargingStation,
  type Connector,
  DefaultSequelizeInstance,
  SequelizeLocationRepository,
  Tenant,
} from '@citrineos/data';

const STATION_ID = 'station-single-connection';

let pgContainer: StartedTestContainer;
let sequelizeInstance: Sequelize;

beforeAll(async () => {
  pgContainer = await new GenericContainer('postgis/postgis:16-3.4-alpine')
    .withEnvironment({
      POSTGRES_USER: 'test',
      POSTGRES_PASSWORD: 'test',
      POSTGRES_DB: 'citrineos_test',
    })
    .withExposedPorts(5432)
    .withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2))
    .start();

  const dbConfig = {
    database: {
      host: pgContainer.getHost(),
      port: pgContainer.getMappedPort(5432),
      database: 'citrineos_test',
      dialect: 'postgres',
      username: 'test',
      password: 'test',
      sync: false,
      alter: false,
      force: false,
      maxRetries: 1,
      retryDelay: 100,
      pool: { max: 1, min: 0, acquire: 3000, idle: 1000 },
    },
  } as unknown as BootstrapConfig;

  sequelizeInstance = DefaultSequelizeInstance.getInstance(dbConfig);
  await sequelizeInstance.query('CREATE EXTENSION IF NOT EXISTS citext;');
  await sequelizeInstance.sync({ force: true });
  await Tenant.create({ id: DEFAULT_TENANT_ID, name: 'Test Tenant' });
  await ChargingStation.create({ id: STATION_ID, isOnline: true, tenantId: DEFAULT_TENANT_ID });
}, 90_000);

afterAll(async () => {
  await sequelizeInstance.close();
  await pgContainer.stop();
});

function connectorWithStatus(status: Connector['status']): Connector {
  return {
    tenantId: DEFAULT_TENANT_ID,
    stationId: STATION_ID,
    connectorId: 1,
    status,
    timestamp: new Date().toISOString(),
  } as Connector;
}

describe('SequelizeLocationRepository.createOrUpdateConnector', () => {
  it('updates an existing connector with only the one connection its transaction holds', async () => {
    const repository = new SequelizeLocationRepository(
      {} as BootstrapConfig,
      undefined,
      sequelizeInstance,
    );
    await repository.createOrUpdateConnector(
      DEFAULT_TENANT_ID,
      connectorWithStatus(ConnectorStatusEnum.Available),
    );

    const updated = await repository.createOrUpdateConnector(
      DEFAULT_TENANT_ID,
      connectorWithStatus(ConnectorStatusEnum.Occupied),
    );

    expect(updated?.status).toBe(ConnectorStatusEnum.Occupied);
  }, 15_000);
});
