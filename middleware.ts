import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Halaman aplikasi (setelah login) tidak boleh diindeks mesin pencari.
 * Landing page dan halaman legal tetap diindeks.
 */
const PRIVATE_PREFIXES = [
  "/dashboard",
  "/login",
  "/forgot-password",
  "/catalog",
  "/wishlist",
  "/cart",
  "/checkout",
  "/my-orders",
  "/orders",
  "/customers",
  "/users",
  "/settings",
  "/profile",
  "/portal-profile",
  "/pos",
  "/admin",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPrivate = PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  const response = NextResponse.next();
  if (isPrivate) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml)$).*)"],
};
