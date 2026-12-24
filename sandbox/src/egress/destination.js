const dns = require('node:dns/promises');
const { isIP } = require('node:net');
const { isPublicAddress } = require('../../../shared/public-address');

const ALLOWED_PORTS = new Set([80, 443, 8080, 8443]);

class BlockedError extends Error {}

// Decides whether the sandbox may connect to a host. Returns the exact address
// to use: looking the name up a second time could give another answer.
//
// testHosts is only set by the tests. It sends names that end in ".test" to a
// container with test pages. No real website can have such a name.
function createDestinationCheck({ lookup = dns.lookup, testHosts = null } = {}) {
  return async function findAddress(host, port) {
    if (!ALLOWED_PORTS.has(port)) throw new BlockedError('port not allowed');
    const name = host
      .replace(/^\[|\]$/g, '')
      .replace(/\.$/, '')
      .toLowerCase();

    if (testHosts && name.endsWith('.test')) {
      const { address } = await lookup(testHosts);
      return address;
    }

    const answers = isIP(name) ? [{ address: name }] : await lookup(name, { all: true });
    // One private address among public ones is already an attack.
    if (answers.length === 0 || !answers.every(({ address }) => isPublicAddress(address))) {
      throw new BlockedError('address not public');
    }
    // Docker networks usually have no IPv6, so prefer IPv4.
    return (answers.find(({ address }) => isIP(address) === 4) ?? answers[0]).address;
  };
}

module.exports = { BlockedError, createDestinationCheck };
