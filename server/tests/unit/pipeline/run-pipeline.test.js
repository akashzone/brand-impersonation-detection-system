const { placeholderCommunity, placeholderModule } = require('../../helpers/placeholder-modules');
const { runPipeline } = require('../../../src/pipeline/run-pipeline');
const { fakeModules, result } = require('../../helpers/fake-modules');
const { createTestLogger } = require('../../helpers/test-logger');

const INPUT = { message: 'private-message' };

describe('runPipeline', () => {
  let log;

  beforeEach(() => {
    log = createTestLogger();
  });

  const run = (modules, options) =>
    runPipeline({ input: INPUT, modules, logger: log.logger, ...options });
  const status = ({ results }, id) => results.find(({ module }) => module === id).status;

  it('gives what M1 found to the other modules', async () => {
    const modules = fakeModules();

    const { assessment } = await run(modules);

    expect(assessment).toMatchObject({ score: 0, tier: 'UNVERIFIED', isComplete: true });
    for (const id of ['m2', 'm3', 'm4', 'm5']) {
      expect(modules[id].collect).toHaveBeenCalledTimes(1);
      expect(modules[id].collect.mock.calls[0][0].urls).toEqual(['https://a.example/']);
    }
  });

  it('reports its stages in order', async () => {
    const onStage = jest.fn();

    await run(fakeModules(), { onStage });

    expect(onStage.mock.calls.flat()).toEqual(['EXTRACTING', 'CHECKING', 'SCORING']);
  });

  it('checks what the sandbox discovers, but nothing twice', async () => {
    const urls = ['https://a.example/', 'https://final.example/'];
    const modules = fakeModules({ m4: { collect: async () => ({ discovered: { urls } }) } });

    await run(modules);

    expect(modules.m2.collect).toHaveBeenCalledTimes(2);
    expect(modules.m2.collect.mock.calls[1][0].urls).toEqual(['https://final.example/']);
    expect(modules.m2.merge).toHaveBeenCalledTimes(1);
  });

  it('finishes when one module fails', async () => {
    const outcome = await run(
      fakeModules({
        m2: { collect: async () => Promise.reject(new Error('broken')) },
        m3: { score: () => result('M3', 100) },
      }),
    );

    expect(status(outcome, 'M2')).toBe('FAILED');
    expect(outcome.assessment).toMatchObject({ score: 30, isComplete: false });
  });

  it('stops a module that takes too long', async () => {
    let signal;
    const collect = (_targets, options) => {
      signal = options.signal;
      return new Promise(() => {});
    };

    const outcome = await run(fakeModules({ m4: { collect, timeoutMs: 20 } }));

    expect(status(outcome, 'M4')).toBe('UNAVAILABLE');
    expect(signal.aborted).toBe(true);
  });

  it('refuses a faulty result', async () => {
    const outcome = await run(fakeModules({ m2: { score: () => ({ module: 'M2', score: 7 }) } }));

    expect(status(outcome, 'M2')).toBe('FAILED');
  });

  it('does not claim that there was nothing to check when M1 fails', async () => {
    const nothing = (id) => () => ({
      ...result(id, 0),
      status: 'NOT_APPLICABLE',
      score: null,
      checkedAt: null,
    });
    const outcome = await run(
      fakeModules({
        m1: { collect: async () => Promise.reject(new Error('broken')) },
        m2: { score: nothing('M2') },
        m5: { collect: async () => ({ status: 'NOT_APPLICABLE' }) },
      }),
    );

    expect(status(outcome, 'M1')).toBe('FAILED');
    expect(status(outcome, 'M2')).toBe('UNAVAILABLE');
    expect(outcome.assessment.community.outcome).toBe('NOT_CHECKED');
  });

  it('is incomplete when only placeholders run', async () => {
    const placeholder = (id) => placeholderModule(id, 'Not built.');

    const { assessment } = await run({
      m1: placeholder('M1'),
      m2: placeholder('M2'),
      m3: placeholder('M3'),
      m4: placeholder('M4'),
      m5: placeholderCommunity(),
    });

    expect(assessment.incompleteChecks).toHaveLength(5);
  });

  it('never logs the message', async () => {
    await run(fakeModules({ m1: { collect: async () => Promise.reject(new Error('broken')) } }));

    expect(log.output()).not.toContain('private-message');
  });
});
