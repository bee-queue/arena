async function handler(req, res) {
  const {queueName, queueHost, id} = req.params;

  const {Queues} = req.app.locals;
  const queue = await Queues.get(queueName, queueHost);
  if (!queue) return res.status(404).send({error: 'queue not found'});

  if (typeof queue.removeJobScheduler !== 'function') {
    return res
      .status(400)
      .send({error: 'queue does not support job schedulers'});
  }

  try {
    const removed = await queue.removeJobScheduler(id);
    if (!removed) return res.status(404).send({error: 'scheduler not found'});
    return res.sendStatus(200);
  } catch (e) {
    const body = {
      error: 'queue error',
      details: e.stack,
    };
    return res.status(500).send(body);
  }
}

module.exports = handler;
