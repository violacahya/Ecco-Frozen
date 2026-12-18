import { normalizeWhatsAppNumber } from "./utils";

export interface RegistrationPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validasi input pendaftaran pelanggan untuk dipakai bersama oleh form frontend
 * dan endpoint `/api/auth/register`.
 */
export function validateRegistrationInput(input: RegistrationPayload): {
  ok: boolean;
  error?: string;
  normalized?: {
    name: string;
    email: string;
    phone: string;
    password: string;
  };
} {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const password = input.password;
  const confirmPassword = input.confirmPassword;

  if (name.length < 2) {
    return { ok: false, error: "Nama lengkap wajib diisi minimal 2 karakter." };
  }
  if (!email) {
    return { ok: false, error: "Email wajib diisi." };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: "Format email tidak valid." };
  }

  const normalizedPhone = normalizeWhatsAppNumber(phone);
  if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
    return {
      ok: false,
      error: "Nomor WhatsApp tidak valid. Gunakan minimal 9 digit (contoh: 081234567890).",
    };
  }

  if (password.length < 6) {
    return { ok: false, error: "Password minimal 6 karakter." };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: "Password dan konfirmasi password harus sama." };
  }

  return {
    ok: true,
    normalized: {
      name,
      email,
      phone,
      password,
    },
  };
}
