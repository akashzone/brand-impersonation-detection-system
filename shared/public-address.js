const { BlockList, isIP } = require('node:net');

// Addresses that are not on the public internet. A link or an outside service
// must never lead us there: 169.254.169.254, for example, gives cloud servers
// their passwords.
const NOT_PUBLIC_IPV4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

// Everything public in IPv6 is in 2000::/3. These parts of it are not, or can
// carry a hidden IPv4 address.
const NOT_PUBLIC_IPV6 = [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
];

const blocked = new BlockList();
NOT_PUBLIC_IPV4.forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv4'));
NOT_PUBLIC_IPV6.forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv6'));

const publicIpv6 = new BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');

function isPublicAddress(address) {
  const version = isIP(address);
  if (version === 4) return !blocked.check(address, 'ipv4');
  if (version === 6) return publicIpv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
  return false;
}

module.exports = { isPublicAddress };
