// These functions run inside the untrusted page, so the page can lie to them.
// The worker checks everything they return and never treats it as true.
/* global document, window */

// Reads what a visitor would see in one frame.
function readFrame() {
  const isVisible = (element) => {
    const box = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return (
      box.width > 1 && box.height > 1 && style.visibility !== 'hidden' && style.display !== 'none'
    );
  };
  const inputs = [...document.querySelectorAll('input, textarea')].slice(0, 500).filter(isVisible);
  const describe = (input) =>
    [
      input.name,
      input.id,
      input.placeholder,
      input.autocomplete,
      input.ariaLabel,
      input.labels?.[0]?.textContent,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 300);

  const OTP =
    /\b(?:otp|one[\s_-]?time|2fa|mfa|verification[\s_-]?code|security[\s_-]?code|passcode|sms[\s_-]?code)\b/i;
  const singleDigits = inputs.filter((input) => input.maxLength === 1).length;

  const texts = (selector, read, max) =>
    [...document.querySelectorAll(selector)]
      .slice(0, max)
      .map((element) => (read(element) ?? '').trim().slice(0, 200))
      .filter(Boolean);
  const text = document.body?.innerText ?? '';

  return {
    title: document.title.slice(0, 300),
    siteName: texts('meta[property="og:site_name"]', (meta) => meta.content, 1)[0] ?? '',
    logos: texts(
      'img[alt], svg[aria-label], [class*="logo" i][aria-label]',
      (element) => element.alt ?? element.getAttribute('aria-label'),
      40,
    ),
    headings: texts('h1', (heading) => heading.innerText, 5),
    hasPasswordField: inputs.some((input) => input.type === 'password'),
    hasOtpField:
      singleDigits >= 4 ||
      inputs.some((input) => input.autocomplete === 'one-time-code' || OTP.test(describe(input))),
    textLength: text.trim().length,
    imageCount: [...document.images].filter(isVisible).length,
    hasChallenge:
      /just a moment|checking your browser|verify(?:ing)? (?:that )?you are (?:a )?human|are you a robot|enable javascript and cookies to continue|unusual traffic|press (?:and|&) hold/i.test(
        `${document.title} ${text.slice(0, 3000)}`,
      ),
  };
}

module.exports = { readFrame };
