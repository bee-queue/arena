const _ = require('lodash');

/**
 * Formats the number into "human readable" number/
 *
 * @param {Number} num The number to format.
 * @returns {string} The number as a string or error text if we couldn't
 *   format it.
 */
function formatBytes(num) {
  if (!Number.isFinite(num)) {
    return 'Could not retrieve value';
  }

  const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB', 'ZiB', 'YiB'];

  const neg = num < 0;
  if (neg) num = -num;

  if (num < 1) {
    return (neg ? '-' : '') + num + ' B';
  }

  const exponent = Math.min(
    Math.floor(Math.log(num) / Math.log(1024)),
    UNITS.length - 1
  );
  const numStr = Number((num / Math.pow(1024, exponent)).toPrecision(3));
  const unit = UNITS[exponent];

  return (neg ? '-' : '') + numStr + ' ' + unit;
}

/**
 * Resolves the text of the Redis INFO command for either client flavour.
 *
 * ioredis returns a promise, but node_redis v3 (used by bee-queue) only takes
 * a callback and returns a boolean, so the callback form is used for both.
 *
 * @param {Object} client A Redis client.
 * @returns {Promise<string|null>} The INFO text, or null if unavailable.
 */
function getInfo(client) {
  if (!client || typeof client.info !== 'function')
    return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const result = client.info((err, reply) =>
      err ? reject(err) : resolve(reply)
    );
    // Clients that report through the returned promise as well (ioredis) also
    // invoke the callback, so only a rejection needs forwarding here.
    if (result && typeof result.catch === 'function') result.catch(reject);
  });
}

const Helpers = {
  getStats: async function (queue) {
    // BullMQ v6 removed `Queue#client`; the raw Redis client now lives on the
    // Redis backend (`getBackend().client`). Bee still exposes `queue.client`.
    // Other backends (e.g. PostgreSQL) have no Redis client, so stats are empty.
    const client =
      typeof queue.getBackend === 'function'
        ? await queue.getBackend().client
        : await queue.client;
    const doc = await getInfo(client);

    const stats = {};
    if (typeof doc === 'string') {
      const totalSystemMemoryPrefix = 'total_system_memory:';
      const usedMemoryPrefix = 'used_memory:';
      const lines = doc.split(/\r?\n/);

      for (const line of lines) {
        for (const metric of Helpers._usefulMetrics) {
          const metricPrefix = metric + ':';
          if (line.indexOf(metricPrefix) === 0) {
            if (
              metricPrefix === totalSystemMemoryPrefix ||
              metricPrefix === usedMemoryPrefix
            ) {
              stats[metric] = formatBytes(
                parseInt(line.substr(metricPrefix.length), 10)
              );
            } else {
              stats[metric] = line.substr(metricPrefix.length);
            }
          }
        }
      }
    }

    return stats;
  },

  isPaused: async function (queue) {
    return queue.isPaused();
  },

  _usefulMetrics: [
    'redis_version',
    'total_system_memory',
    'used_memory',
    'mem_fragmentation_ratio',
    'connected_clients',
    'blocked_clients',
  ],

  /**
   * Valid states for a job in bee queue
   */
  BEE_STATES: ['waiting', 'active', 'succeeded', 'failed', 'delayed'],

  /**
   * Valid states for a job in bullmq queue
   */
  BULLMQ_STATES: [
    'waiting',
    'prioritized',
    'active',
    'completed',
    'failed',
    'delayed',
    'waiting-children',
  ],
};

module.exports = Helpers;
