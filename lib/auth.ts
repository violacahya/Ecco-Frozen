/**
 * Utilitas autentikasi untuk mode penyimpanan lokal (localStorage).
 *
 * Catatan: aplikasi ini masih berjalan tanpa backend. Hash di bawah ini
 * membuat kata sandi tidak lagi tersimpan sebagai teks polos di localStorage,
 * tetapi TIDAK menggantikan autentikasi server yang sesungguhnya.
 */

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
  0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
  0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
  0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
  0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/** SHA-256 sinkron (hex) agar cocok dengan alur state React yang ada. */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLength = bytes.length * 8;
  const totalLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const buffer = new Uint8Array(totalLength);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;

  const view = new DataView(buffer.buffer);
  view.setUint32(totalLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(totalLength - 4, bitLength >>> 0);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < totalLength; offset += 64) {
    for (let t = 0; t < 16; t += 1) {
      w[t] = view.getUint32(offset + t * 4);
    }
    for (let t = 16; t < 64; t += 1) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let t = 0; t < 64; t += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + K[t] + w[t]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((value) => value.toString(16).padStart(8, "0"))
    .join("");
}

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(buffer);
  } else {
    for (let i = 0; i < bytes; i += 1) buffer[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(buffer)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function createSalt(): string {
  return randomHex(16);
}

export function hashPassword(password: string, salt: string): string {
  return sha256Hex(`${salt}:${password}:ecco-frozen`);
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  return hashPassword(password, salt) === hash;
}

export function createRecoveryCode(): string {
  const digits = randomHex(4);
  const number = parseInt(digits, 16) % 1000000;
  return String(number).padStart(6, "0");
}

export interface PasswordCheck {
  ok: boolean;
  score: number;
  message: string;
}

/** Kebijakan kata sandi minimal 8 karakter dengan variasi huruf/angka. */
export function checkPasswordStrength(password: string): PasswordCheck {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length < 8) {
    return { ok: false, score, message: "Kata sandi minimal 8 karakter." };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      ok: false,
      score,
      message: "Gunakan kombinasi huruf dan angka agar lebih aman.",
    };
  }
  if (password.toLowerCase() === "password" || password.toLowerCase() === "12345678") {
    return { ok: false, score: 0, message: "Kata sandi terlalu mudah ditebak." };
  }
  return {
    ok: true,
    score,
    message: score >= 4 ? "Kata sandi kuat." : "Kata sandi cukup. Pertimbangkan simbol.",
  };
}

/* ----------------------------- Sesi ----------------------------- */

export const SESSION_IDLE_MINUTES = 8 * 60; // 8 jam tanpa aktivitas
export const SESSION_ABSOLUTE_DAYS = 7;
export const REMEMBER_IDLE_DAYS = 7;
export const REMEMBER_ABSOLUTE_DAYS = 30;

export function buildSessionExpiry(remember: boolean, from = Date.now()) {
  const idleMs = (remember ? REMEMBER_IDLE_DAYS * 24 * 60 : SESSION_IDLE_MINUTES) * 60 * 1000;
  const absoluteMs = (remember ? REMEMBER_ABSOLUTE_DAYS : SESSION_ABSOLUTE_DAYS) * 24 * 60 * 60 * 1000;
  return {
    lastActiveAt: new Date(from).toISOString(),
    expiresAt: new Date(from + absoluteMs).toISOString(),
    idleDeadline: new Date(from + idleMs).toISOString(),
  };
}
