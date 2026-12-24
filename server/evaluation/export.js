// Calculates the module scores from the saved snapshots and writes them for the
// Python evaluation. Needs no network, database or keys.
//   npm run evaluation:export
const fs = require('node:fs');
const path = require('node:path');
const { parseMessages } = require('./messages');
const { changedModules, toScores } = require('./scores');

const DATA = path.join(__dirname, '../../evaluation/data');
const read = (name) => fs.readFileSync(path.join(DATA, name), 'utf8');

try {
  const messages = parseMessages(read('messages.jsonl'));
  const snapshots = read('snapshots.jsonl').split('\n').filter(Boolean).map(JSON.parse);
  const analysed = new Set(snapshots.map(({ id }) => id));
  const usable = messages.filter(({ label }) => label !== 'EXCLUDED');
  const missing = usable.filter(({ id }) => !analysed.has(id));
  if (missing.length > 0) throw new Error(`${missing.length} messages have no snapshot yet`);

  for (const snapshot of snapshots) {
    const changed = changedModules(snapshot);
    if (changed.length > 0) {
      console.warn(`${snapshot.id}: rules changed since the snapshot (${changed.join(', ')})`);
    }
  }

  const known = new Set(usable.map(({ id }) => id));
  const output = {
    exportedAt: new Date().toISOString(),
    excluded: messages.length - usable.length,
    // Both labels, for the agreement between the two people who labelled.
    labelPairs: messages
      .filter(({ secondLabel }) => secondLabel)
      .map(({ label, secondLabel }) => [label, secondLabel]),
    messages: snapshots.filter(({ id }) => known.has(id)).map(toScores),
  };
  fs.writeFileSync(path.join(DATA, 'scores.json'), `${JSON.stringify(output, null, 1)}\n`);
  console.log(`Wrote ${output.messages.length} messages to evaluation/data/scores.json`);
} catch (error) {
  console.error('Could not export the scores:', error.message);
  process.exitCode = 1;
}
