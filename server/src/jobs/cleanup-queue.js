const { Queue, Worker } = require('bullmq');

const QUEUE_NAME = 'cleanup';
const EVERY_MS = 15 * 60 * 1000;

// Runs the clean-up every 15 minutes. With several workers it still runs once,
// because they share the queue.
async function startCleanup({ connection, cleanUp, logger }) {
  const queue = new Queue(QUEUE_NAME, { connection });
  queue.on('error', () => {});
  await queue.upsertJobScheduler(
    'every-15-minutes',
    { every: EVERY_MS },
    { opts: { removeOnComplete: true, removeOnFail: 10 } },
  );

  const worker = new Worker(QUEUE_NAME, cleanUp, { connection });
  worker.on('error', (error) => logger.error({ err: error }, 'Clean-up worker error'));
  worker.on('failed', (_job, error) => logger.error({ err: error }, 'Clean-up failed'));
  worker.on('completed', (_job, deleted) => logger.info({ deleted }, 'Clean-up finished'));

  return async function stop() {
    await worker.close();
    await queue.close();
  };
}

module.exports = { startCleanup };
