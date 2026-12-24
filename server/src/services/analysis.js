const { AppError } = require('../lib/errors');

// Accepts a message for analysis. The worker does the actual work later.
function createAnalysisService({ reports, queue }) {
  return {
    async submit(input, logger) {
      const reportId = await reports.create(input);
      try {
        await queue.add(reportId);
      } catch (error) {
        logger.error({ err: error, reportId }, 'Could not add the analysis to the queue');
        // Nobody would ever process it, so don't keep the message.
        await reports.remove(reportId);
        throw new AppError(
          503,
          'QUEUE_UNAVAILABLE',
          'The analysis cannot start right now. Please try again later.',
        );
      }
      return reportId;
    },
  };
}

module.exports = { createAnalysisService };
