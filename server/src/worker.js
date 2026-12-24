const { Worker } = require('bullmq');
const { loadEnvOrExit } = require('./config/env');
const { QUEUE_NAME } = require('./jobs/analysis-queue');
const { startCleanup } = require('./jobs/cleanup-queue');
const { createAnalysisProcessor } = require('./jobs/process-analysis');
const { createDatabase } = require('./lib/database');
const { createLogger } = require('./lib/logger');
const { createRedis } = require('./lib/redis');
const { createModules } = require('./modules');
const { createReportService } = require('./services/reports');
const { createRetentionService } = require('./services/retention');

const CONCURRENCY = 2;

const env = loadEnvOrExit();
const logger = createLogger({ level: env.LOG_LEVEL });
const database = createDatabase(env.DATABASE_URL);
// BullMQ needs these two options, because the worker waits for jobs for as
// long as it takes.
const redis = createRedis(env.REDIS_URL, logger, {
  enableOfflineQueue: true,
  maxRetriesPerRequest: null,
});

const reports = createReportService({ database });
const modules = createModules({ env, logger, database, redis });
const processAnalysis = createAnalysisProcessor({ reports, modules, logger });

const worker = new Worker(QUEUE_NAME, (job) => processAnalysis(job.data.reportId), {
  connection: redis,
  concurrency: CONCURRENCY,
  lockDuration: 60_000,
});

worker.on('ready', () => logger.info('Worker is waiting for jobs'));
worker.on('error', (error) => logger.error({ err: error }, 'Worker error'));
worker.on('failed', async (job, error) => {
  const isLastAttempt = !job || job.attemptsMade >= (job.opts.attempts ?? 1);
  logger.error({ err: error, reportId: job?.data.reportId, isLastAttempt }, 'Analysis failed');
  if (job && isLastAttempt) {
    await reports
      .fail(job.data.reportId)
      .catch((err) => logger.error({ err }, 'Could not mark the report as failed'));
  }
});

const cleanup = startCleanup({
  connection: redis,
  cleanUp: createRetentionService({ database, reports, auditDays: env.AUDIT_RETENTION_DAYS }),
  logger,
});
cleanup.catch((error) => logger.error({ err: error }, 'Could not plan the clean-up'));

async function shutDown(signal) {
  logger.info(`${signal} received, finishing current jobs`);
  setTimeout(() => process.exit(1), 30_000).unref();
  await worker.close();
  await cleanup.then((stop) => stop()).catch(() => {});
  redis.disconnect();
  await database.$disconnect();
  logger.info('Worker stopped');
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
