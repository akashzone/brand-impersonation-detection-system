const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { isPublicAddress } = require('../../../../shared/public-address');
const { getPublicJson, publicLookup } = require('../../../src/lib/public-https');

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111'])('allows %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    '127.0.0.1',
    '0.0.0.0',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    '64:ff9b::7f00:1',
    'fe80::1',
    'fd00::1',
    '2002:7f00:1::',
    '2001::1',
    'localhost',
    '',
    '0177.0.0.1',
    '2130706433',
  ])('refuses "%s"', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});

describe('getPublicJson', () => {
  // Plays an HTTPS server that gives these answers one after another.
  function server(...answers) {
    return jest.fn((_url, _options, callback) => {
      const { status, location, body = '{}' } = answers.shift();
      const req = new EventEmitter();
      req.destroy = (error) => req.emit('error', error);
      req.end = () => {
        const res = Object.assign(new PassThrough(), {
          statusCode: status,
          headers: { location },
        });
        callback(res);
        res.end(body);
      };
      return req;
    });
  }

  it('returns the answer', async () => {
    const request = server({ status: 200, body: '{"a":1}' });

    await expect(getPublicJson('https://a.example/', { request })).resolves.toEqual({
      status: 200,
      json: { a: 1 },
    });
    expect(request.mock.calls[0][1].lookup).toBe(publicLookup);
  });

  it('follows a safe redirect', async () => {
    const request = server({ status: 302, location: '/b' }, { status: 404 });

    expect((await getPublicJson('https://a.example/', { request })).status).toBe(404);
    expect(request.mock.calls[1][0].href).toBe('https://a.example/b');
  });

  it.each([
    'http://a.example/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://2130706433/',
    'https://a.example:5432/',
    'https://user@a.example/',
    'file:///etc/passwd',
  ])('refuses %s, also as a redirect', async (target) => {
    const request = server({ status: 302, location: target });

    await expect(getPublicJson(target, { request })).rejects.toThrow('allowed');
    expect(request).not.toHaveBeenCalled();
    await expect(getPublicJson('https://a.example/', { request })).rejects.toThrow('allowed');
  });

  it('stops after too many redirects', async () => {
    const request = server(...Array(4).fill({ status: 302, location: 'https://a.example/' }));

    await expect(getPublicJson('https://a.example/', { request })).rejects.toThrow('redirects');
  });

  it('stops reading an answer that is too large', async () => {
    const request = server({ status: 200, body: 'a'.repeat(2 * 1024 * 1024 + 1) });

    await expect(getPublicJson('https://a.example/', { request })).rejects.toThrow('large');
  });

  it('refuses a name that leads to this computer', async () => {
    const error = await new Promise((resolve) => publicLookup('localhost', {}, resolve));

    expect(error.message).toContain('not public');
  });
});
