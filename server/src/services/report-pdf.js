const path = require('node:path');
const PDFDocument = require('pdfkit');

const FONT_DIR = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
const COLOURS = { UNVERIFIED: '#475569', CAUTION: '#b45309', HIGH_RISK: '#b91c1c' };
const TIER_NAMES = { UNVERIFIED: 'Unverified', CAUTION: 'Caution', HIGH_RISK: 'High risk' };
const STATUS_NAMES = {
  APPLIED: 'Checked',
  NOT_APPLICABLE: 'Nothing to check',
  UNAVAILABLE: 'Not checked',
  INCONCLUSIVE: 'Partly checked',
  FAILED: 'Failed',
};

// PDF readers turn addresses into links by themselves. "hxxp" and "[.]" stop
// that, so nobody opens a dangerous page by accident.
function defang(text) {
  return text
    .replace(/\bhttp(s?):\/\//gi, 'hxxp$1://')
    .replace(/(?<=[\p{L}\p{N}])\.(?=[\p{L}\p{N}-]{2,})/gu, '[.]');
}

const formatDate = (date) =>
  new Date(date).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });

// Creates the report as a PDF. pictures is a list of { url, image }.
function createReportPdf(report, pictures = []) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: { Title: 'Collaboration message report' },
  });
  doc.registerFont('normal', path.join(FONT_DIR, 'DejaVuSans.ttf'));
  doc.registerFont('bold', path.join(FONT_DIR, 'DejaVuSans-Bold.ttf'));

  const write = (text, { font = 'normal', size = 9.5, colour = '#1e293b', gap = 0.3 } = {}) => {
    doc.font(font).fontSize(size).fillColor(colour).text(text, { lineGap: 1.5 }).moveDown(gap);
  };

  write('Collaboration message report', { font: 'bold', size: 18, gap: 0.2 });
  write(`Created ${formatDate(report.completedAt)} UTC`, { colour: '#64748b', gap: 1 });

  write(`${TIER_NAMES[report.tier]} – ${report.score} of 100`, {
    font: 'bold',
    size: 15,
    colour: COLOURS[report.tier],
  });
  write(report.summary, { size: 10.5 });
  if (report.completenessNote) write(report.completenessNote, { font: 'bold', colour: '#b45309' });
  write(report.community.explanation, { gap: 1 });

  for (const module of report.modules) {
    if (doc.y > 680) doc.addPage();
    write(module.name, { font: 'bold', size: 12, gap: 0.1 });
    write(
      `${STATUS_NAMES[module.status]}. ${
        module.score === null ? 'No score' : `Score ${module.score} of 100`
      }, weight ${module.weight}%, adds ${module.points} points.`,
      { colour: '#64748b' },
    );
    write(module.explanation);
    for (const { points, description, subject } of module.evidence) {
      const label = points > 0 ? `[${points}] ` : '';
      write(`•  ${label}${description}${subject ? `\n    ${defang(subject)}` : ''}`);
    }
    doc.moveDown(0.6);
  }

  for (const { url, image } of pictures) {
    doc.addPage();
    write('Picture of an opened page', { font: 'bold', size: 12, gap: 0.1 });
    write(defang(url), { colour: '#64748b' });
    doc.image(image, { fit: [495, 600] });
  }

  doc.moveDown();
  write(
    'This report shows indicators, not proof. No result means that a message, brand or person is genuine. Confirm an offer through the official website of the brand.',
    { size: 8.5, colour: '#64748b' },
  );
  doc.end();
  return doc;
}

module.exports = { createReportPdf, defang };
