const { runPipeline } = require('../pipeline/run-pipeline');

// Handles one analysis job from start to finish.
function createAnalysisProcessor({ reports, modules, logger }) {
  return async function processAnalysis(reportId) {
    const log = logger.child({ reportId });
    const input = await reports.start(reportId);
    if (!input) {
      log.warn('Report has expired or is already finished');
      return;
    }

    const outcome = await runPipeline({
      input,
      modules,
      logger: log,
      onStage: (stage) => reports.setStage(reportId, stage),
    });
    await reports.complete(reportId, outcome);
    log.info(
      { tier: outcome.assessment.tier, isComplete: outcome.assessment.isComplete },
      'Analysis completed',
    );
  };
}

module.exports = { createAnalysisProcessor };
