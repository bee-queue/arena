async function handler(req, res) {
  const {queueName, queueHost} = req.params;
  const {name, data, opts} = req.body;

  const {Queues} = req.app.locals;

  const queue = await Queues.get(queueName, queueHost);
  if (!queue) return res.status(404).json({error: 'queue not found'});

  const queueConfig = Queues.list().find(
    (q) => q.name === queueName && q.hostId === queueHost
  );
  const allowedNames = queueConfig && queueConfig.jobNames;
  if (
    Array.isArray(allowedNames) &&
    allowedNames.length &&
    !allowedNames.map(String).includes(name)
  ) {
    return res.status(400).json({
      error: `job name must be one of: ${allowedNames.join(', ')}`,
    });
  }

  try {
    await Queues.set(queue, data, name, opts);
  } catch (err) {
    return res.status(500).json({error: err.message});
  }
  return res.sendStatus(200);
}

module.exports = handler;
