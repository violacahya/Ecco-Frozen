import { NextResponse } from "next/server";
import { verifyScryptPassword } from "@/lib/password";

interface VerifyRequestBody {
  password?: string;
  storedHash?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as VerifyRequestBody;
    const password = String(body.password ?? "");
    const storedHash = String(body.storedHash ?? "");

    if (!password || !storedHash) {
      return NextResponse.json({ ok: false, valid: false }, { status: 400 });
    }

    const valid = await verifyScryptPassword(password, storedHash);
    return NextResponse.json({ ok: true, valid });
  } catch {
    return NextResponse.json(
      { ok: false, valid: false, error: "Gagal memverifikasi kata sandi." },
      { status: 500 },
    );
  }
}
