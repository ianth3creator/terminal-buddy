import os from "node:os";

/** IPv4 addresses a phone on the same Wi-Fi could reach, most likely first. */
export function lanAddresses(): string[] {
  const out: { addr: string; score: number }[] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family !== "IPv4" || i.internal) continue;
      // Skip virtual adapters (WSL, Hyper-V, VirtualBox, Docker, VPNs) where we can tell.
      if (/vEthernet|WSL|Hyper-V|VirtualBox|VMware|docker|Loopback|tailscale|zerotier/i.test(name)) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 3;
      if (/^192\.168\./.test(i.address)) score += 2;
      if (/^10\./.test(i.address) || /^172\.(1[6-9]|2\d|3[01])\./.test(i.address)) score += 1;
      out.push({ addr: i.address, score });
    }
  }
  return out.sort((a, b) => b.score - a.score).map((x) => x.addr);
}
