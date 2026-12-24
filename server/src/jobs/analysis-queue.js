const { Queue } = require('bullmq');

const QUEUE_NAME = 'analysis';

// Jobs hold only a report ID, so no message text is left behind in Redis.
function createAnalysisQueue(connection) {
  const queue = new Queue(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'fixed', delay: 2_000 },
      removeOnComplete: true,
      removeOnFail: { age: 24 * 60 * 60 },
    },
  });
  // The connection logs its own errors. Without this, they would be printed too.
  queue.on('error', () => {});

  return {
    add: (reportId) => queue.add('analyse', { reportId }, { jobId: reportId }),
    close: () => queue.close(),
  };
}

module.exports = { QUEUE_NAME, createAnalysisQueue };
