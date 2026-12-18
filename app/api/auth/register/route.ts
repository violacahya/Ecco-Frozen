import { NextResponse } from "next/server";
import { validateRegistrationInput } from "@/lib/auth-validation";
import { hashPassword } from "@/lib/password";

interface RegisterRequestBody {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  existingEmails?: string[];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as RegisterRequestBody;
    const validation = validateRegistrationInput({
      name: String(body.name ?? ""),
      email: String(body.email ?? ""),
      phone: String(body.phone ?? ""),
      password: String(body.password ?? ""),
      confirmPassword: String(body.confirmPassword ?? ""),
    });

    if (!validation.ok || !validation.normalized) {
      return NextResponse.json(
        { ok: false, error: validation.error ?? "Data pendaftaran tidak valid." },
        { status: 400 },
      );
    }

    const existingEmails = Array.isArray(body.existingEmails)
      ? body.existingEmails.map((item) => String(item).trim().toLowerCase())
      : [];

    if (existingEmails.includes(validation.normalized.email)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Email sudah terdaftar. Silakan gunakan email lain atau masuk ke akun Anda.",
        },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(validation.normalized.password);

    return NextResponse.json(
      {
        ok: true,
        data: {
          name: validation.normalized.name,
          email: validation.normalized.email,
          phone: validation.normalized.phone,
          passwordHash,
          role: "customer",
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Terjadi kesalahan saat memproses pendaftaran." },
      { status: 500 },
    );
  }
}
