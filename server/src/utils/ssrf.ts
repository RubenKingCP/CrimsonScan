import dns from "node:dns/promises";
import net from "node:net";

// Ranges the server never scans, no matter what
const blocker = new net.BlockList();

// IPv4: "this network", loopback, private ranges
blocker.addSubnet("0.0.0.0", 8, "ipv4");
blocker.addSubnet("127.0.0.0", 8, "ipv4");
blocker.addSubnet("10.0.0.0", 8, "ipv4");
blocker.addSubnet("172.16.0.0", 12, "ipv4");
blocker.addSubnet("192.168.0.0", 16, "ipv4");
// NEW: link-local, where cloud metadata (169.254.169.254) lives
blocker.addSubnet("169.254.0.0", 16, "ipv4");
// Tailscale / CGNAT
blocker.addSubnet("100.64.0.0", 10, "ipv4");
// Network benchmarking, multicast, reserved (includes broadcast)
blocker.addSubnet("198.18.0.0", 15, "ipv4");
blocker.addSubnet("224.0.0.0", 4, "ipv4");
blocker.addSubnet("240.0.0.0", 4, "ipv4");

// IPv6: loopback, private, link-local
blocker.addSubnet("::1", 128, "ipv6");
blocker.addSubnet("fc00::", 7, "ipv6");
blocker.addSubnet("fe80::", 10, "ipv6");
// NAT64: the last 32 bits hold an IPv4 address, which could be a private one
blocker.addSubnet("64:ff9b::", 96, "ipv6");



export async function isSafeUrl(url: string): Promise<boolean> {
  // FIX: lowercase, and strip the IPv6 brackets: "[::1]" -> "::1"
  const hostname = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, "");

  // BlockList only understands IPs, so "localhost" or evil.com -> 127.0.0.1
  // would otherwise slip through.
  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    return false; // can't resolve -> not safe
  }

  // FIX: check() takes ONE family string. lookup gives 4 or 6, so map it.
  for (const { address, family } of addresses) {
    const type = family === 6 ? "ipv6" : "ipv4";
    if (blocker.check(address, type)) return false;
  }

  return true;
}