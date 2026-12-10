const _ = require('lodash');
const moment = require('moment');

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

  if (
    !queue.IS_BULLMQ ||
    typeof queue.getJobSchedulers !== 'function' ||
    typeof queue.getJobSchedulersCount !== 'function'
  )
    return res
      .status(400)
      .json({message: 'Queue does not support job schedulers'});

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const pageSize = Math.max(parseInt(req.query.pageSize, 10) || 20, 1);
  const order = req.query.order === 'desc' ? 'desc' : 'asc';
  const startId = (page - 1) * pageSize;
  const endId = startId + pageSize - 1;

  const [schedulers, count] = await Promise.all([
    queue.getJobSchedulers(startId, endId, order === 'asc'),
    queue.getJobSchedulersCount(),
  ]);

  const jobSchedulers = schedulers.map((s) => ({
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
  }));

  const totalPages = Math.max(_.ceil(count / pageSize), 1);
  let pages = _.range(page - 6, page + 7).filter(
    (p) => p >= 1 && p <= totalPages
  );
  if (!pages.length) pages = [1];

  return res.render('dashboard/templates/jobSchedulers', {
    basePath,
    queueName,
    queueHost,
    jobSchedulers,
    jobSchedulersCount: count,
    currentPage: page,
    pageSize,
    order,
    pages,
    lastPage: _.last(pages),
    hasFlows: Flows.hasFlows(),
  });
}

module.exports = handler;
