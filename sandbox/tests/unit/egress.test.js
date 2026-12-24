const http = require('node:http');
const net = require('node:net');
const { BlockedError, createDestinationCheck } = require('../../src/egress/destination');
const { createProxy } = require('../../src/egress/proxy');

const answers =
  (...addresses) =>
  async () =>
    addresses.map((address) => ({ address }));

describe('destination check', () => {
  const check = (host, port, lookup = answers('93.184.216.34')) =>
    createDestinationCheck({ lookup })(host, port);

  it('returns the address that was checked', async () => {
    await expect(check('site.example', 443)).resolves.toBe('93.184.216.34');
  });

  it.each([
    ['127.0.0.1'],
    ['[::1]'],
    ['169.254.169.254'],
    ['10.0.0.5'],
    ['[::ffff:127.0.0.1]'],
    ['[fd00::1]'],
  ])('blocks %s', async (host) => {
    await expect(check(host, 80)).rejects.toThrow(BlockedError);
  });

  it.each([
    ['a private address', answers('192.168.1.1')],
    ['a public and a private address', answers('93.184.216.34', '127.0.0.1')],
    ['no address', answers()],
  ])('blocks a name with %s', async (_name, lookup) => {
    await expect(check('evil.example', 80, lookup)).rejects.toThrow(BlockedError);
  });

  it.each([22, 25, 3000, 5432, 6379, NaN])('blocks port %s', async (port) => {
    await expect(check('site.example', port)).rejects.toThrow(BlockedError);
  });

  it('looks a name up only once, so that the answer cannot change (DNS rebinding)', async () => {
    const lookup = jest
      .fn()
      .mockResolvedValueOnce([{ address: '93.184.216.34' }])
      .mockResolvedValue([{ address: '127.0.0.1' }]);

    await expect(check('rebind.example', 80, lookup)).resolves.toBe('93.184.216.34');
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('has no special rule for .test names outside the tests', async () => {
    await expect(check('a.test', 80, answers('172.18.0.5'))).rejects.toThrow(BlockedError);
  });
});

describe('proxy', () => {
  const servers = [];
  const listen = async (server) => {
    servers.push(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
  };
  afterEach(() => servers.splice(0).forEach((server) => server.close()));

  const get = (proxyPort, path, headers) =>
    new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port: proxyPort, path, headers, agent: false }, (res) => {
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        })
        .on('error', reject);
    });

  const connect = (proxyPort, target) =>
    new Promise((resolve) => {
      const socket = net.connect(proxyPort, '127.0.0.1', () =>
        socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`),
      );
      socket.once('data', (data) => {
        socket.destroy();
        resolve(data.toString().split('\r\n')[0]);
      });
    });

  it('passes a request on without the headers for the proxy', async () => {
    let seen;
    const website = await listen(
      http.createServer((req, res) => {
        seen = req.headers;
        res.end('hello');
      }),
    );
    const findAddress = jest.fn(async () => '127.0.0.1');
    const proxy = await listen(createProxy({ findAddress }));

    const { status, body } = await get(proxy, `http://site.example:${website}/a`, {
      'Proxy-Authorization': 'secret',
    });

    expect([status, body]).toEqual([200, 'hello']);
    expect(findAddress).toHaveBeenCalledWith('site.example', website);
    expect(seen.host).toBe(`site.example:${website}`);
    expect(seen).not.toHaveProperty('proxy-authorization');
  });

  it('refuses blocked destinations', async () => {
    const proxy = await listen(createProxy({ findAddress: createDestinationCheck() }));

    const response = await get(proxy, 'http://169.254.169.254/latest/meta-data/');
    expect(response.status).toBe(403);
    expect(response.headers['x-blocked-by-sandbox']).toBe('1');
    expect(await connect(proxy, '127.0.0.1:443')).toContain('403');
    expect(await connect(proxy, '[::1]:443')).toContain('403');
    expect(await connect(proxy, '93.184.216.34:22')).toContain('403');
  });

  it('is not a web server itself', async () => {
    const proxy = await listen(createProxy({ findAddress: createDestinationCheck() }));

    expect((await get(proxy, '/')).status).toBe(400);
  });
});
