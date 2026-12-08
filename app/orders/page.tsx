"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { Spinner } from "@/components/ui";

export default function OrdersRedirectPage() {
  const { isCustomer, ready } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (isCustomer) {
      router.replace("/my-orders");
    } else {
      router.replace("/admin/orders");
    }
  }, [ready, isCustomer, router]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "60vh",
        flexDirection: "column",
        gap: "1rem",
      }}
    >
      <Spinner />
      <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
        Mengarahkan ke daftar pesanan...
      </p>
    </div>
  );
}
