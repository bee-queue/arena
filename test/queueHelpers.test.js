const test = require('node:test');
const assert = require('node:assert');
const QueueHelpers = require('../src/server/views/helpers/queueHelpers');

const INFO =
  'redis_version:7.0.0\r\nused_memory:1048576\r\nconnected_clients:2\r\n';

test('getStats reads INFO from a callback-only client (node_redis v3, bee-queue)', async () => {
  // node_redis v3 commands take a callback and return a boolean.
  const client = {
    info(cb) {
      setImmediate(() => cb(null, INFO));
      return true;
    },
  };
  const stats = await QueueHelpers.getStats({client});
  assert.strictEqual(stats.redis_version, '7.0.0');
  assert.strictEqual(stats.used_memory, '1 MiB');
});

test('getStats reads INFO from a promise client (ioredis)', async () => {
  const client = {
    info(cb) {
      const p = Promise.resolve(INFO);
      if (cb) p.then((r) => cb(null, r));
      return p;
    },
  };
  const stats = await QueueHelpers.getStats({client});
  assert.strictEqual(stats.redis_version, '7.0.0');
});

test('getStats returns empty stats when the queue has no client', async () => {
  assert.deepStrictEqual(await QueueHelpers.getStats({client: null}), {});
});
