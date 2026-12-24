const { open } = require('./docker');

// Opens three test pages in one job and returns them by name.
async function look(...names) {
  const response = await open(...names.map((name) => `http://${name}.test/`));
  const { pages } = await response.json();
  return Object.fromEntries(names.map((name, index) => [name, pages[index]]));
}

describe('looking at pages', () => {
  it('finds login forms and takes a picture', async () => {
    const { login, otp, hidden } = await look('login', 'otp', 'hidden');

    expect(login.computer).toMatchObject({
      outcome: 'LOADED',
      status: 200,
      finalUrl: 'http://login.test/',
      content: { title: 'Nike Partner Login', hasPasswordField: true, hasOtpField: false },
    });
    const picture = Buffer.from(login.computer.screenshot, 'base64');
    expect(picture.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(login.phone.screenshot).toBeNull();
    expect(otp.computer.content).toMatchObject({ hasPasswordField: false, hasOtpField: true });
    expect(hidden.computer.content.hasPasswordField).toBe(false);
  });

  it('follows redirects of servers and scripts, and looks into frames', async () => {
    const { hops, frame, plain } = await look('hops', 'frame', 'plain');

    expect(hops.computer.addresses).toEqual([
      'http://hops.test/',
      'http://hops2.test/',
      'http://hops3.test/',
      'http://login.test/',
    ]);
    expect(hops.computer.finalUrl).toBe('http://login.test/');
    expect(frame.computer.content.hasPasswordField).toBe(true);
    expect(plain.computer.content).toMatchObject({ hasPasswordField: false, headings: ['Hello'] });
  });

  it('calculates the hash of downloads without opening them', async () => {
    const { download, file, disguised } = await look('download', 'file', 'disguised');

    // The SHA-256 of "MZ harmless test file".
    const sha256 = require('node:crypto')
      .createHash('sha256')
      .update('MZ harmless test file')
      .digest('hex');
    expect(download.computer.downloads).toEqual([
      { name: 'MediaKit.exe', url: 'http://file.test/', sha256, size: 21, kind: 'executable' },
    ]);
    expect(file.computer).toMatchObject({ outcome: 'DOWNLOAD', content: null });
    expect(disguised.computer.downloads[0]).toMatchObject({
      name: 'brief.pdf',
      kind: 'executable',
    });
  });

  it('sees when a page hides something', async () => {
    const { challenge, phone, forbidden } = await look('challenge', 'phone', 'forbidden');

    expect(challenge.computer.content.hasChallenge).toBe(true);
    expect(phone.computer.content.hasPasswordField).toBe(false);
    expect(phone.phone.content.hasPasswordField).toBe(true);
    expect(forbidden.computer.status).toBe(403);
  });

  it('survives difficult pages', async () => {
    const { empty, slow, dialog } = await look('empty', 'slow', 'dialog');

    expect(empty.computer.content.textLength).toBe(0);
    expect(slow.computer.outcome).toBe('UNREACHABLE');
    expect(dialog.computer.outcome).toBe('LOADED');
  });
});
