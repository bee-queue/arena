const moment = require('moment');
const QueueHelpers = require('../helpers/queueHelpers');

const JOB_SCHEDULERS_PAGE_SIZE = 20;

/**
 * Fetches the first page of job schedulers (BullMQ v5.16+/v6). Job schedulers
 * are not a job state, so they never show up in the job counts.
 */
async function getJobSchedulers(queue) {
  if (typeof queue.getJobSchedulers !== 'function') return {};
  try {
    const [schedulers, count] = await Promise.all([
      queue.getJobSchedulers(0, JOB_SCHEDULERS_PAGE_SIZE - 1, true),
      queue.getJobSchedulersCount(),
    ]);
    return {
      jobSchedulers: schedulers.map((s) => ({
        id: s.key,
        name: s.name,
        schedule: s.pattern
          ? s.pattern
          : s.every
          ? `every ${moment.duration(Number(s.every)).humanize()}`
          : '',
        tz: s.tz,
        next: s.next,
        iterationCount: s.iterationCount,
        limit: s.limit,
      })),
      jobSchedulersCount: count,
      jobSchedulersTruncated: count > schedulers.length,
    };
  } catch (err) {
    console.error('Failed to fetch job schedulers', err);
    return {};
  }
}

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
  let schedulerInfo = {};
  if (queue.IS_BEE) {
    jobCounts = await queue.checkHealth();
    delete jobCounts.newestJob;
  } else if (queue.IS_BULLMQ) {
    jobCounts = await queue.getJobCounts(...QueueHelpers.BULLMQ_STATES);
    schedulerInfo = await getJobSchedulers(queue);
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
    ...schedulerInfo,
    hasFlows: Flows.hasFlows(),
    globalConfig,
    jobCounts,
    stats,
    hasReadReplica,
    replicaStats,
  });
}

module.exports = handler;
