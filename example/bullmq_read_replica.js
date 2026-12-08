const Arena = require('../');
const {Queue, Worker} = require('bullmq');

// Select ports that are unlikely to be used by other services a developer might be running locally.
const HTTP_SERVER_PORT = 4735;
// Principal redis, used for reads and writes.
const REDIS_SERVER_PORT = 6379;
// Replica of the principal redis (see docker-compose.yml), used only for reads.
const REDIS_REPLICA_PORT = 6380;

async function main() {
  const queueName = 'name_of_my_queue';

  // Producers and workers always talk to the principal redis.
  const queue = new Queue(queueName, {
    connection: {port: REDIS_SERVER_PORT},
  });

  new Worker(
    queueName,
    async function (job) {
      await job.updateProgress(20);

      // Wait 5sec
      await new Promise((res) => setTimeout(res, 5000));

      // Randomly succeeds or fails the job to put some jobs in completed and some in failed.
      if (Math.random() > 0.5) {
        throw new Error('fake error');
      }
    },
    {
      concurrency: 10,
      connection: {port: REDIS_SERVER_PORT},
    }
  );

  await queue.addBulk(
    Array.from(Array(50).keys()).map((index) => ({
      name: 'job',
      data: {idx: index, foo: 'bar'},
    }))
  );
  await queue.add('delayed', {}, {delay: 60 * 1000});

  Arena(
    {
      BullMQ: Queue,

      queues: [
        {
          name: queueName,
          hostId: 'Queue Server 1',
          type: 'bullmq',

          // Principal connection: used for every write (add, retry, remove, ...).
          redis: {port: REDIS_SERVER_PORT},

          // Optional read replica: used only for read operations. When set, the
          // jobs by state page also shows the stats of both connections.
          readReplica: {
            redis: {port: REDIS_REPLICA_PORT},
          },
        },
      ],
    },
    {
      activeHostId: 'Queue Server 1',
      port: HTTP_SERVER_PORT,
    }
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
