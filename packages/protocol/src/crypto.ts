/**
 * End-to-end encryption for the relay (Web Crypto: works the same in Node 20+ and browsers).
 *
 * Pairing secret: 32 random bytes, shared once through the QR code inside the URL fragment
 * (#k=...), which browsers never send to any server. From it we derive:
 *  - the AES-256-GCM key that locks every message, and
 *  - the relay room id (a hash), so the relay can route without ever holding the secret.
 */

const subtle = globalThis.crypto.subtle;
/** Spelled this way so it type-checks under both Node and DOM typings. */
type Key = Awaited<ReturnType<typeof subtle.importKey>>;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64Url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function newSecret(): string {
  return toB64Url(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

async function hkdf(secret: string, info: string, bits: number): Promise<ArrayBuffer> {
  const base = await subtle.importKey("raw", fromB64Url(secret) as Uint8Array<ArrayBuffer>, "HKDF", false, ["deriveBits"]);
  return subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode("terminal-buddy/v1"), info: enc.encode(info) }, base, bits);
}

/** Relay room id: safe to show the relay, reveals nothing about the key. */
export async function roomId(secret: string): Promise<string> {
  return toB64Url(new Uint8Array(await hkdf(secret, "room", 128)));
}

export type Direction = "to-phone" | "to-laptop";

export class Box {
  private constructor(private readonly key: Key) {}

  static async fromSecret(secret: string): Promise<Box> {
    const raw = await hkdf(secret, "aes-gcm", 256);
    return new Box(await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
  }

  /** The direction is bound in as associated data, so a message can't be bounced back at its sender. */
  async seal(value: unknown, dir: Direction): Promise<string> {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(
      await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(dir) }, this.key, enc.encode(JSON.stringify(value))),
    );
    const out = new Uint8Array(iv.length + ct.length);
    out.set(iv);
    out.set(ct, iv.length);
    return toB64Url(out);
  }

  /** Returns null for anything that doesn't decrypt (wrong key, tampered, or junk). */
  async open<T = unknown>(sealed: string, dir: Direction): Promise<T | null> {
    try {
      const bytes = fromB64Url(sealed);
      if (bytes.length < 13) return null;
      const pt = await subtle.decrypt(
        { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: enc.encode(dir) },
        this.key,
        bytes.slice(12),
      );
      return JSON.parse(dec.decode(pt)) as T;
    } catch {
      return null;
    }
  }
}

/** Plain control frames the relay itself sends (no secrets in them). */
export type RelayControl = {
  relay: "phone-joined" | "laptop-online" | "laptop-offline" | "terminal-offline";
  phones?: number;
  /** For terminal-offline: which tb went away. */
  tid?: string;
};
