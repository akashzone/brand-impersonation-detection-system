const { failed, unavailable } = require('../modules/module-outcomes');
const { emptyTargets, hasTargets, mergeTargets, newTargets } = require('../modules/targets');
const { assessRisk } = require('../scoring/assess-risk');
const { parseModuleResult } = require('../scoring/module-result');

class ModuleTimeoutError extends Error {}

// Gives a module a time limit. The signal tells it to stop its own requests.
async function withTimeLimit(timeoutMs, run) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new ModuleTimeoutError(`No result within ${timeoutMs} ms`));
      controller.abort();
    }, timeoutMs);
  });

  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Runs all modules on one message. One failing module never stops the others.
//
// 1. M1 reads the message and finds links, senders and names.
// 2. M2 to M5 check those at the same time.
// 3. M2, M3 and M5 check anything new that M4 found.
// 4. The scoring engine combines the results.
async function runPipeline({
  input,
  modules,
  logger,
  onStage = async () => {},
  now = () => new Date(),
}) {
  const durations = {};

  // Runs one step of a module. A failure becomes an ordinary value.
  async function attempt(module, run) {
    const startedAt = performance.now();
    try {
      return { value: await withTimeLimit(module.timeoutMs, run) };
    } catch (error) {
      logger.error({ err: error, module: module.id }, 'Module failed');
      return { problem: error instanceof ModuleTimeoutError ? 'TIMEOUT' : 'ERROR' };
    } finally {
      durations[module.id] = Math.round(
        (durations[module.id] ?? 0) + performance.now() - startedAt,
      );
    }
  }

  // Turns what a module observed into a checked result.
  function score(module, { value, problem }) {
    const checkedAt = now().toISOString();
    if (problem === 'TIMEOUT') {
      return unavailable(module.id, 'This check took too long and was stopped.', { checkedAt });
    }
    if (problem) return failed(module.id, checkedAt);

    try {
      return parseModuleResult(module.score(value));
    } catch (error) {
      logger.error({ err: error, module: module.id }, 'Module returned a faulty result');
      return failed(module.id, checkedAt);
    }
  }

  const { m1, m2, m3, m4, m5 } = modules;

  await onStage('EXTRACTING');
  const text = await attempt(m1, (signal) => m1.collect(input, { signal }));
  const targets = mergeTargets(emptyTargets(), text.value?.targets ?? {});

  await onStage('CHECKING');
  const collect = (module, what) => attempt(module, (signal) => module.collect(what, { signal }));
  const checks = await Promise.all([m2, m3, m4, m5].map((module) => collect(module, targets)));
  const [links, domains, page, community] = checks;

  const discovered = newTargets(page.value?.discovered ?? {}, targets);
  if (hasTargets(discovered)) {
    // The brand and sender are still needed to judge a newly found domain.
    const context = { ...discovered, brands: targets.brands, agencies: targets.agencies };
    const second = await Promise.all([m2, m3, m5].map((module) => collect(module, context)));

    [
      [m2, links],
      [m3, domains],
      [m5, community],
    ].forEach(([module, first], index) => {
      const next = second[index];
      if (first.problem) return;
      if (next.problem) first.problem = next.problem;
      else first.value = module.merge(first.value, next.value);
    });
  }

  await onStage('SCORING');
  const results = [score(m1, text), score(m2, links), score(m3, domains), score(m4, page)];
  // Without M1 the other modules had no input. "Nothing to check" would then
  // be wrong, because we don't know what was in the message.
  if (text.problem) {
    results.forEach((result, index) => {
      if (result.status === 'NOT_APPLICABLE') {
        results[index] = unavailable(result.module, 'The message could not be read.', {
          checkedAt: now().toISOString(),
        });
      }
    });
  }

  let communityResult = community.value;
  if (community.problem) communityResult = { status: 'FAILED' };
  else if (text.problem) communityResult = { status: 'UNAVAILABLE' };

  return {
    assessment: assessRisk({ results, community: communityResult }),
    results,
    durations,
    screenshots: page.value?.screenshots ?? [],
  };
}

module.exports = { runPipeline };
