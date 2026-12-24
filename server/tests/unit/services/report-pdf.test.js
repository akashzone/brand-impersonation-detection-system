const { defang } = require('../../../src/services/report-pdf');

describe('defang', () => {
  it.each([
    ['https://evil.example/a.html', 'hxxps://evil[.]example/a[.]html'],
    ['http://1.2.3.4', 'hxxp://1.2.3.4'],
    ['a@evil.com', 'a@evil[.]com'],
    ['Pay today. Thanks', 'Pay today. Thanks'],
  ])('makes "%s" impossible to click', (text, expected) => {
    expect(defang(text)).toBe(expected);
  });
});
