const _ = require('lodash');

class Queues {
  constructor(config) {
    this._queues = {};
    this._readQueues = {};

    this.useCdn = {
      value: true,
      get useCdn() {
        return this.value;
      },
      set useCdn(newValue) {
        this.value = newValue;
      },
    };

    this.setConfig(config);
  }

  list() {
    return this._config.queues;
  }

  setConfig(config) {
    this._config = {...config, queues: config.queues.slice()};

    if (!this._config.queues.length) {
      throw new Error('unsupported configuration: no queues configured');
    }

    if (!this._checkConstructors()) {
      throw new TypeError(
        'as of 3.0.0, bull-arena requires that the queue constructors be provided to Arena'
      );
    }
  }

  _checkConstructors() {
    let hasBee = false,
      hasBullMQ = false;
    for (const queue of this._config.queues) {
      if (queue.type === 'bee') hasBee = true;
      else if (queue.type === 'bullmq') hasBullMQ = true;
      else return false;

      if (hasBee && hasBullMQ) break;
    }

    return (
      (hasBee || hasBullMQ) &&
      (!hasBee || !!this._config.Bee) &&
      (!hasBullMQ || !!this._config.BullMQ)
    );
  }

  _findConfig(queueName, queueHost) {
    return _.find(this._config.queues, {
      name: queueName,
      hostId: queueHost,
    });
  }

  /**
   * Builds the redis connection options from a connection config, which can
   * be either `redis` client options, a `url`, or `host`/`port`/... fields.
   *
   * @param {Object} connConfig
   */
  _buildConnection(connConfig) {
    const {port, host, db, password, url, redis, tls} = connConfig;

    const redisHost = {host};
    if (password) redisHost.password = password;
    if (port) redisHost.port = port;
    if (db) redisHost.db = db;
    if (tls) redisHost.tls = tls;

    return redis || url || redisHost;
  }

  _createQueue(queueConfig, connection, {readOnly = false} = {}) {
    const {type, name, prefix} = queueConfig;

    const options = {};
    if (prefix) options.prefix = prefix;

    let queue;
    if (type === 'bee') {
      const {Bee} = this._config;
      queue = new Bee(name, {
        ...options,
        redis: connection,
        isWorker: false,
        getEvents: false,
        sendEvents: false,
        storeJobs: false,
      });
      queue.IS_BEE = true;
    } else {
      const {BullMQ} = this._config;
      // A read replica rejects writes, so skip the meta update BullMQ performs
      // when a queue is instantiated.
      if (readOnly) options.skipMetasUpdate = true;
      queue = new BullMQ(name, {
        connection,
        ...options,
      });
      queue.IS_BULLMQ = true;
    }

    if (readOnly) queue.IS_READ_REPLICA = true;

    return queue;
  }

  /**
   * Returns the queue instance bound to the principal connection. Use it for
   * any operation that writes to redis.
   */
  async get(queueName, queueHost) {
    const queueConfig = this._findConfig(queueName, queueHost);
    if (!queueConfig) return null;

    if (this._queues[queueHost] && this._queues[queueHost][queueName]) {
      return this._queues[queueHost][queueName];
    }

    const queue = this._createQueue(
      queueConfig,
      this._buildConnection(queueConfig)
    );

    this._queues[queueHost] = this._queues[queueHost] || {};
    this._queues[queueHost][queueName] = queue;

    return queue;
  }

  /**
   * Whether the queue has a `readReplica` connection configured.
   */
  hasReadReplica(queueName, queueHost) {
    const queueConfig = this._findConfig(queueName, queueHost);
    return !!(queueConfig && queueConfig.readReplica);
  }

  /**
   * Returns the queue instance to be used for read only operations. When a
   * `readReplica` connection is configured, a dedicated queue instance bound
   * to it is returned, otherwise falls back to the principal queue instance.
   */
  async getReader(queueName, queueHost) {
    const queueConfig = this._findConfig(queueName, queueHost);
    if (!queueConfig) return null;
    if (!queueConfig.readReplica) return this.get(queueName, queueHost);

    if (this._readQueues[queueHost] && this._readQueues[queueHost][queueName]) {
      return this._readQueues[queueHost][queueName];
    }

    const queue = this._createQueue(
      queueConfig,
      this._buildConnection(queueConfig.readReplica),
      {readOnly: true}
    );

    this._readQueues[queueHost] = this._readQueues[queueHost] || {};
    this._readQueues[queueHost][queueName] = queue;

    return queue;
  }

  /**
   * Creates and adds a job with the given `data` to the given `queue`.
   *
   * @param {Object} queue A bee or bullmq queue class
   * @param {Object} data The data to be used within the job
   * @param {String} name The name of the job (optional)
   * @param {Object} opts The opts to be used within the job
   */
  async set(queue, data, name, opts) {
    if (queue.IS_BEE) {
      return queue.createJob(data).save();
    } else {
      const args = [
        data,
        {
          ...opts,
          removeOnComplete: false,
          removeOnFail: false,
        },
      ];

      if (name) args.unshift(name);
      return queue.add.apply(queue, args);
    }
  }
}

module.exports = Queues;
