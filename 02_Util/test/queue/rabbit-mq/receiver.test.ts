// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import type { RabbitMQChannelManager } from '../../../src/queue/rabbit-mq/ChannelManager.js';
import { RabbitMqReceiver } from '../../../src/queue/rabbit-mq/receiver.js';

function recordingChannel() {
  const calls: string[] = [];
  const record = (name: string, result?: unknown) =>
    vi.fn(async () => {
      calls.push(name);
      return result;
    });
  const channel = {
    assertExchange: record('assertExchange'),
    assertQueue: record('assertQueue'),
    bindQueue: record('bindQueue'),
    prefetch: record('prefetch'),
    consume: record('consume', { consumerTag: 'consumer-1' }),
  };
  return { channel, calls };
}

function receiverOn(channel: object, prefetch?: number): RabbitMqReceiver {
  const channelManager = {
    getChannel: vi.fn(async () => channel),
  } as unknown as RabbitMQChannelManager;
  return new RabbitMqReceiver('citrineos', channelManager, undefined, undefined, prefetch);
}

describe('RabbitMqReceiver.subscribe', () => {
  it('limits the consumer to 10 unacknowledged messages before it starts consuming', async () => {
    const { channel, calls } = recordingChannel();

    await receiverOn(channel).subscribe('transactions_requests');

    expect(channel.prefetch).toHaveBeenCalledWith(10);
    expect(calls.indexOf('prefetch')).toBeLessThan(calls.indexOf('consume'));
  });

  it('uses the limit it was given', async () => {
    const { channel } = recordingChannel();

    await receiverOn(channel, 3).subscribe('1:station-a');

    expect(channel.prefetch).toHaveBeenCalledWith(3);
  });
});
