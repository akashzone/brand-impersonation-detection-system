const { compose, open, run } = require('./docker');

const node = (code) => run('sandbox', 'node', '-e', code);

// These tests attack the container. They must pass before the results of the
// sandbox mean anything.
describe('sandbox isolation', () => {
  const canConnect = (host, port) =>
    node(
      `require('net').connect({host:'${host}',port:${port},timeout:3000}).on('connect',()=>process.exit(0)).on('error',()=>process.exit(3)).on('timeout',()=>process.exit(3))`,
    ).code === 0;

  it('has no way to the internet or to this computer except the proxy', () => {
    expect(canConnect('egress', 8080)).toBe(true);
    for (const [host, port] of [
      ['1.1.1.1', 443],
      ['8.8.8.8', 53],
      ['host.docker.internal', 5433],
      ['host.docker.internal', 6380],
      ['website', 80],
    ]) {
      expect([host, canConnect(host, port)]).toEqual([host, false]);
    }
  });

  it('runs as an ordinary user without special rights', () => {
    const { output } = run(
      'sandbox',
      'sh',
      '-c',
      'id -u; grep -E "CapEff|NoNewPrivs" /proc/self/status',
    );

    expect(output).toMatch(/^1\d{3}\n/);
    expect(output).toMatch(/CapEff:\s+0+\n/);
    expect(output).toMatch(/NoNewPrivs:\s+1/);
  });

  it('cannot change its disk or run programs from temporary storage', () => {
    expect(run('sandbox', 'touch', '/app/x').code).not.toBe(0);
    expect(run('sandbox', 'touch', '/etc/x').code).not.toBe(0);
    const program = 'cp /bin/true /tmp/t; chmod +x /tmp/t; /tmp/t';
    expect(run('sandbox', 'sh', '-c', program).output).toContain('Permission denied');
  });

  it('has no secrets, no files of this computer and no Docker socket', () => {
    const { output } = run('sandbox', 'env');
    expect(output).not.toMatch(/KEY|SECRET|PASSWORD|DATABASE|REDIS/);
    expect(run('sandbox', 'ls', '/var/run/docker.sock').code).not.toBe(0);
    const [container] = JSON.parse(
      require('node:child_process').execFileSync(
        'docker',
        ['inspect', compose('ps', '-q', 'sandbox').trim()],
        { encoding: 'utf8' },
      ),
    );
    expect(container.Mounts).toEqual([]);
    expect(container.HostConfig).toMatchObject({ Privileged: false, ReadonlyRootfs: true });
    expect(container.HostConfig.Memory).toBeGreaterThan(0);
    expect(container.HostConfig.PidsLimit).toBeGreaterThan(0);
  });

  it('does not let a page reach anything inside', async () => {
    const { pages } = await (await open('http://attack.test/')).json();
    expect(pages[0].computer.outcome).toBe('LOADED');

    const { output } = run('website', 'wget', '-qO-', 'http://127.0.0.1/hits');
    const hits = JSON.parse(output);
    expect(hits).toContain('STARTED');
    expect(hits.filter((hit) => /^(?:READ|IMAGE|SOCKET)/.test(hit))).toEqual([]);
  });

  // Up to three links go into one job, because the sandbox restarts after each.
  it.each([
    [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:3000/health',
      'http://2130706433/',
    ],
    ['http://[::ffff:127.0.0.1]/', 'http://to-metadata.test/', 'http://to-localhost.test/'],
  ])('blocks %s, %s and %s', async (...urls) => {
    const { pages } = await (await open(...urls)).json();

    expect(pages).toHaveLength(3);
    for (const { computer, phone } of pages) {
      for (const visit of [computer, phone]) {
        expect(['BLOCKED', 'UNREACHABLE']).toContain(visit.outcome);
        expect(visit).toMatchObject({ content: null, screenshot: null, finalUrl: null });
      }
    }
  });

  it('does not open local files after a redirect', async () => {
    const { pages } = await (await open('http://to-file.test/')).json();

    expect(pages[0].computer.content).toBeNull();
  });

  it.each([['file:///etc/passwd'], ['chrome://version'], ['javascript:alert(1)'], ['not a link']])(
    'refuses to open %s',
    async (url) => {
      expect((await open(url)).status).toBe(400);
    },
  );

  it('starts every job in a clean container', async () => {
    const started = () =>
      require('node:child_process')
        .execFileSync(
          'docker',
          ['inspect', '-f', '{{.State.StartedAt}}', compose('ps', '-aq', 'sandbox').trim()],
          { encoding: 'utf8' },
        )
        .trim();
    await open('http://cookie-set.test/');
    const before = started();
    await open('http://cookie-set.test/');

    expect(started()).not.toBe(before);
    const { output } = run('website', 'wget', '-qO-', 'http://127.0.0.1/hits');
    expect(output).not.toContain('COOKIE');
  });
});
