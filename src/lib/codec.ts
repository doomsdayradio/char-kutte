import { deflateSync, inflateSync } from "fflate";
import { designSchema, MAX_HEX, CURRENT_VERSION, type Design } from "./design";
import { checksum, generateDesign } from "./seed";

export const MAGIC = "4b55545445";
const HEADER_BYTES = 14;
const MAX_JSON_BYTES = 65536;

export function assertHexLength(hex: string): void {
  if (hex.length > MAX_HEX) throw new Error(`Der Link darf höchstens ${MAX_HEX} Hex-Zeichen enthalten (aktuell ${hex.length}). Bitte entferne einige Objekte oder kürze Texte.`);
}

export function encodeDesign(design: Design): string {
  const parsed = designSchema.safeParse(design);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const bytes = new TextEncoder().encode(JSON.stringify(parsed.data));
  if (bytes.length > MAX_JSON_BYTES) throw new Error("Die Gestaltung ist zu groß.");
  const compressed = deflateSync(bytes, { level: 9 });
  const packet = new Uint8Array(HEADER_BYTES + compressed.length);
  packet.set([0x4b, 0x55, 0x54, 0x54, 0x45, parsed.data.version]);
  const view = new DataView(packet.buffer);
  view.setUint32(6, bytes.length);
  view.setUint32(10, checksum(bytes));
  packet.set(compressed, HEADER_BYTES);
  const hex = Array.from(packet, (byte) => byte.toString(16).padStart(2, "0")).join("");
  assertHexLength(hex);
  return hex;
}

export function decodeDesign(input: string): Design {
  assertHexLength(input);
  if (!/^[0-9a-f]+$/i.test(input)) throw new Error("Der Link enthält keinen gültigen Hex-Code.");
  const hex = input.toLowerCase();
  if (!hex.startsWith(MAGIC)) return designSchema.parse(generateDesign(hex));
  if (hex.length % 2 || hex.length <= HEADER_BYTES * 2) throw new Error("Der Gestaltungslink ist abgeschnitten.");
  const packet = Uint8Array.from(hex.match(/.{2}/g)!, (pair) => parseInt(pair, 16));
  if (packet[5] < 1 || packet[5] > CURRENT_VERSION) throw new Error("Diese Link-Version wird noch nicht unterstützt.");
  const view = new DataView(packet.buffer);
  const size = view.getUint32(6);
  if (size === 0 || size > MAX_JSON_BYTES) throw new Error("Der Gestaltungslink ist zu groß oder beschädigt.");
  let bytes: Uint8Array;
  try {
    // The fixed output buffer bounds allocation even for malicious compression ratios.
    bytes = inflateSync(packet.subarray(HEADER_BYTES), { out: new Uint8Array(size + 1) });
  } catch {
    throw new Error("Der komprimierte Gestaltungslink ist beschädigt.");
  }
  if (bytes.length !== size || checksum(bytes) !== view.getUint32(10)) throw new Error("Die Prüfsumme des Links stimmt nicht. Bitte kopiere den vollständigen Link.");
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("Die Gestaltungsdaten sind nicht lesbar.");
  }
  const parsed = designSchema.safeParse(data);
  if (!parsed.success) throw new Error(`Ungültige Gestaltung: ${parsed.error.issues[0].message}`);
  if (parsed.data.version !== packet[5]) throw new Error("Die Link-Version stimmt nicht mit der Gestaltung überein.");
  return parsed.data;
}
