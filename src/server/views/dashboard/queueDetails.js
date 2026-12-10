const QueueHelpers = require('../helpers/queueHelpers');

async function handler(req, res) {
  const {queueName, queueHost} = req.params;
  const {Queues, Flows} = req.app.locals;
  const queue = await Queues.getReader(queueName, queueHost);
  const basePath = req.baseUrl;

  if (!queue)
    return res.status(404).render('dashboard/templates/queueNotFound', {
      basePath,
      queueName,
      queueHost,
      hasFlows: Flows.hasFlows(),
    });

  let jobCounts, hasRateLimitTtl, isPaused, globalConfig;
  if (queue.IS_BEE) {
    jobCounts = await queue.checkHealth();
    delete jobCounts.newestJob;
  } else if (queue.IS_BULLMQ) {
    jobCounts = await queue.getJobCounts(...QueueHelpers.BULLMQ_STATES);
    if (queue.getMeta) {
      const meta = await queue.getMeta();
      if (meta) {
        const {paused, ...restMeta} = meta;
        globalConfig = restMeta;
      }
    }
  } else {
    jobCounts = await queue.getJobCounts();
  }

  if (queue.IS_BULLMQ) {
    const rateLimitTtl = await queue.getRateLimitTtl();
    hasRateLimitTtl = rateLimitTtl > 0;
  }

  // `queue` is the read queue; when a read replica is configured the principal
  // stats come from the principal connection and the replica stats are shown too.
  const hasReadReplica = Queues.hasReadReplica(queueName, queueHost);
  let stats, replicaStats;
  if (hasReadReplica) {
    const primaryQueue = await Queues.get(queueName, queueHost);
    [stats, replicaStats] = await Promise.all([
      QueueHelpers.getStats(primaryQueue),
      QueueHelpers.getStats(queue),
    ]);
  } else {
    stats = await QueueHelpers.getStats(queue);
  }

  // Optional list of job names configured for the queue; when present the
  // "Add Job" form offers them as a filterable list instead of free text.
  const queueConfig = Queues.list().find(
    (q) => q.name === queueName && q.hostId === queueHost
  );
  const jobNames =
    queueConfig &&
    Array.isArray(queueConfig.jobNames) &&
    queueConfig.jobNames.length
      ? queueConfig.jobNames.map(String)
      : null;

  if (!queue.IS_BEE) {
    isPaused = await QueueHelpers.isPaused(queue);
  }

  return res.render('dashboard/templates/queueDetails', {
    basePath,
    hasRateLimitTtl,
    isPaused,
    queueName,
    queueHost,
    queueIsBee: !!queue.IS_BEE,
    queueIsBullMQ: !!queue.IS_BULLMQ,
    jobNames,
    hasFlows: Flows.hasFlows(),
    globalConfig,
    jobCounts,
    stats,
    hasReadReplica,
    replicaStats,
  });
}

module.exports = handler;
