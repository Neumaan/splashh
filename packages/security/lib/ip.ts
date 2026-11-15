import { BlockList, isIP } from "node:net";

/**
 * Every range that must never be reachable from a user-supplied URL: loopback,
 * private, CGNAT, link-local (cloud metadata), multicast, reserved, and the
 * IPv6 equivalents. `BlockList` does the prefix arithmetic; hand-rolled CIDR
 * checks are how off-by-one holes get in.
 */
const BLOCKED = new BlockList();
const IPV6_FAMILY = 6;

const IPV4_RANGES: readonly (readonly [string, number])[] = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved and broadcast
];

const IPV6_RANGES: readonly (readonly [string, number])[] = [
  ["::", 128], // unspecified
  ["::1", 128], // loopback
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, embeds an IPv4 address
  ["64:ff9b::", 96], // NAT64
];

for (const [network, prefix] of IPV4_RANGES) {
  BLOCKED.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of IPV6_RANGES) {
  BLOCKED.addSubnet(network, prefix, "ipv6");
}

/**
 * A resolved answer is only usable if it is globally routable unicast. A
 * non-IP string is not an answer, so it is rejected too.
 *
 * `BlockList.check` maps IPv4-mapped IPv6 addresses (`::ffff:127.0.0.1` and
 * the hex form `::ffff:7f00:1`) onto the IPv4 rules when checked as `ipv6`.
 * Doing that parsing by hand added a second, weaker implementation with no
 * observable difference; mutation testing flagged every branch as equivalent.
 */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) {
    return false;
  }
  return !BLOCKED.check(address, family === IPV6_FAMILY ? "ipv6" : "ipv4");
}
