"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useApp } from "@/lib/app-context";
import { ROLE_LABEL } from "@/lib/types";
import { avatarColor, cn, initials } from "@/lib/utils";
import {
  CartIcon,
  CloseIcon,
  DashboardIcon,
  LogoutIcon,
  MenuIcon,
  MessageIcon,
  PackageIcon,
  PrinterIcon,
  ShieldIcon,
  SnowflakeIcon,
  TruckIcon,
  UserCheckIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
} from "./icons";

interface NavItem {
  href: string;
  label: string;
  icon: typeof DashboardIcon;
  badge?: number;
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const {
    ready,
    currentUser,
    linkedCustomer,
    isAdmin,
    isStaff,
    isCustomer,
    cart,
    dbOrders,
    logout,
  } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (ready && !currentUser) router.replace("/login");
  }, [ready, currentUser, router]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  const navItems: NavItem[] = useMemo(() => {
    if (isCustomer) {
      const myActiveOrders = (dbOrders || []).filter(
        (o) =>
          o.customer_id === currentUser?.id &&
          (o.status === "menunggu_ongkir" ||
            o.status === "menunggu_pembayaran" ||
            o.status === "menunggu_konfirmasi" ||
            o.status === "diproses" ||
            o.status === "dikirim"),
      ).length;

      return [
        { href: "/dashboard", label: "Portal Saya", icon: DashboardIcon },
        { href: "/catalog", label: "Katalog Frozen", icon: PackageIcon },
        {
          href: "/cart",
          label: "Keranjang",
          icon: CartIcon,
          badge: cart.length || undefined,
        },
        {
          href: "/my-orders",
          label: "Pesanan Saya",
          icon: TruckIcon,
          badge: myActiveOrders || undefined,
        },
        {
          href: "/portal-profile",
          label: "Profil & Bantuan",
          icon: MessageIcon,
        },
        { href: "/profile", label: "Keamanan Akun", icon: ShieldIcon },
      ];
    }

    const pendingOrders = (dbOrders || []).filter(
      (o) => o.status === "menunggu_ongkir" || o.status === "menunggu_konfirmasi",
    ).length;

    const base: NavItem[] = [
      { href: "/dashboard", label: "Dashboard CRM", icon: DashboardIcon },
      {
        href: "/admin/orders",
        label: "Pesanan Online",
        icon: TruckIcon,
        badge: pendingOrders || undefined,
      },
      { href: "/admin/products", label: "Produk & Stok", icon: PackageIcon },
      { href: "/pos", label: "Aplikasi Kasir", icon: WalletIcon },
      { href: "/customers", label: "Pelanggan B2B", icon: UsersIcon },
      { href: "/catalog", label: "Lihat Katalog", icon: CartIcon },
    ];
    if (isAdmin) {
      base.push({ href: "/users", label: "Manajemen Akun", icon: UserPlusIcon });
      base.push({ href: "/settings", label: "Pengaturan", icon: ShieldIcon });
    }
    base.push({ href: "/profile", label: "Profil Saya", icon: UserCheckIcon });
    return base;
  }, [isCustomer, isAdmin, isStaff, currentUser, cart, dbOrders]);

  if (!ready || !currentUser) {
    return (
      <div className="app-loading">
        <div className="app-loading-logo">
          <SnowflakeIcon size={28} />
        </div>
        <p>Memuat Ecco Frozen Food…</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Tutup menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={cn("sidebar", sidebarOpen && "sidebar-open")}>
        <div className="sidebar-brand">
          <span className="brand-mark">
            <SnowflakeIcon size={22} />
          </span>
          <span className="brand-text">
            <strong>Ecco Frozen Food</strong>
            <small>{isCustomer ? "Portal Pelanggan" : "Frozen Food Division"}</small>
          </span>
          <button
            type="button"
            className="sidebar-close"
            aria-label="Tutup menu"
            onClick={() => setSidebarOpen(false)}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Navigasi utama">
          <p className="sidebar-label">{isCustomer ? "Menu Pelanggan" : "Menu Utama"}</p>
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn("nav-link", active && "nav-link-active")}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="nav-badge">{item.badge}</span>
                ) : (
                  active && <span className="nav-dot" aria-hidden="true" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-card">
          <span className="sidebar-card-icon">
            {isCustomer ? <UserCheckIcon size={18} /> : <SnowflakeIcon size={18} />}
          </span>
          <p className="sidebar-card-title">
            {isCustomer ? linkedCustomer?.company ?? "Akun Mitra" : "Mode Demo Aktif"}
          </p>
          <p className="sidebar-card-text">
            {isCustomer
              ? "Akun demo pelanggan: Anda dapat memesan produk, melacak cold-chain, dan mengirim tiket."
              : "Data tersimpan otomatis di penyimpanan browser perangkat ini."}
          </p>
        </div>

        <div className="sidebar-user">
          <span
            className="avatar avatar-md"
            style={{ background: avatarColor(currentUser.id) }}
            aria-hidden="true"
          >
            {initials(currentUser.name)}
          </span>
          <span className="sidebar-user-meta">
            <strong>{currentUser.name}</strong>
            <small>{ROLE_LABEL[currentUser.role]}</small>
          </span>
          <button
            type="button"
            className="icon-button icon-button-dark"
            title="Keluar"
            aria-label="Keluar"
            onClick={logout}
          >
            <LogoutIcon size={18} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu-button"
            aria-label="Buka menu"
            onClick={() => setSidebarOpen(true)}
          >
            <MenuIcon size={20} />
          </button>
          <div className="topbar-context">
            <span className="topbar-eyebrow">
              {isCustomer ? "Portal Pelanggan · Ecco Frozen Food" : "Ecco Frozen Food"}
            </span>
            <span className="topbar-title">{title}</span>
          </div>
          <div className="topbar-right">
            <span
              className={cn(
                "topbar-role-pill",
                isCustomer && "role-pill-customer",
                isAdmin && "role-pill-admin",
              )}
            >
              {isCustomer ? "Mode Pelanggan" : ROLE_LABEL[currentUser.role]}
            </span>
            <span className="topbar-date">
              {new Date().toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            <span
              className="avatar avatar-sm topbar-avatar"
              style={{ background: avatarColor(currentUser.id) }}
              title={currentUser.name}
            >
              {initials(currentUser.name)}
            </span>
          </div>
        </header>

        <main className="page">
          <div className="page-head">
            <div>
              <h1 className="page-title">{title}</h1>
              {subtitle && <p className="page-subtitle">{subtitle}</p>}
            </div>
            {actions && <div className="page-actions">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
