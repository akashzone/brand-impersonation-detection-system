const fileSharingHosts = require('../../../../shared/file-sharing.json');
const fileTypes = require('../../../../shared/file-types.json');

const RULES = {
  executable: {
    ruleId: 'M2_PROGRAM_FILE',
    points: 70,
    description: 'This file is a program, script, installer or disk image. Real briefs never are.',
  },
  macroOffice: {
    ruleId: 'M2_MACRO_DOCUMENT',
    points: 50,
    description: 'This Office file can contain macros, which can run programs.',
  },
  archive: {
    ruleId: 'M2_ARCHIVE_FILE',
    points: 40,
    description: 'This file is an archive, which can hide a dangerous file from scanners.',
  },
};

const SHARED_FILE = {
  ruleId: 'M2_RISKY_FILE_ON_SHARING_SITE',
  points: 30,
  description: 'This link leads to an archive or program on a public file-sharing service.',
};

// Returns "executable", "macroOffice", "archive", "document" or null. Windows
// ignores dots and spaces at the end of a name, so "a.exe. " is a program too.
function fileKind(name) {
  const extension = /\.([a-z0-9]{1,5})[.\s]*$/i.exec(name)?.[1].toLowerCase();
  return Object.keys(fileTypes).find((kind) => fileTypes[kind].includes(extension)) ?? null;
}

// realKind is known when the sandbox saw the first bytes of the file. It wins
// over a harmless name such as "brief.pdf".
function attachmentFinding(name, realKind = null) {
  const rule = RULES[fileKind(name)] ?? RULES[realKind];
  return rule ? { ...rule, subject: name } : null;
}

function isFileSharing(url) {
  const { hostname } = new URL(url);
  return fileSharingHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

// The name is in the address itself, or is known because the sandbox
// downloaded the file.
function sharedFileFinding(url, name = decodeLastPart(url)) {
  const kind = fileKind(name);
  if (!isFileSharing(url) || !['archive', 'executable'].includes(kind)) return null;
  return { ...SHARED_FILE, subject: url };
}

function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function decodeLastPart(url) {
  // MediaFire and others add a part such as "/file" behind the name.
  const parts = new URL(url).pathname.split('/').map(decode);
  return parts.findLast((part) => fileKind(part)) ?? '';
}

module.exports = { attachmentFinding, fileKind, sharedFileFinding };
