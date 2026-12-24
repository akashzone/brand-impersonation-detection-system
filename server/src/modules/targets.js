// What the modules look at. M1 fills this from the message, and M4 can add
// final addresses and downloads that it discovers.
function emptyTargets() {
  return {
    brands: [],
    agencies: [],
    senders: [],
    handles: [],
    urls: [],
    attachmentNames: [],
    fileHashes: [],
  };
}

function uniqueBy(items, keyOf) {
  return [...new Map(items.map((item) => [keyOf(item), item])).values()];
}

const keyOf = (item) => (typeof item === 'string' ? item.toLowerCase() : JSON.stringify(item));

// URLs keep their case, because the part after the domain is case-sensitive.
const keyFor = { urls: (url) => url };

function mergeTargets(...list) {
  return Object.fromEntries(
    Object.keys(emptyTargets()).map((name) => [
      name,
      uniqueBy(
        list.flatMap((targets) => targets[name] ?? []),
        keyFor[name] ?? keyOf,
      ),
    ]),
  );
}

// The targets in "found" that are not in "known" yet.
function newTargets(found, known) {
  const complete = { ...emptyTargets(), ...found };
  return Object.fromEntries(
    Object.keys(emptyTargets()).map((name) => {
      const key = keyFor[name] ?? keyOf;
      const knownKeys = new Set(known[name].map(key));
      return [name, uniqueBy(complete[name], key).filter((item) => !knownKeys.has(key(item)))];
    }),
  );
}

function hasTargets(targets) {
  return Object.values(targets).some((items) => items.length > 0);
}

module.exports = { emptyTargets, hasTargets, mergeTargets, newTargets };
