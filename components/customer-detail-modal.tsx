"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Avatar, EmptyState, Modal, OrderStatusBadge, StatusBadge } from "./ui";
import { useApp } from "@/lib/app-context";
import { useToast } from "./toast";
import {
  ACTIVITY_LABEL,
  SEGMENT_LABEL,
  STATUS_LABEL,
  type ActivityType,
  type Customer,
  type CustomerStatus,
} from "@/lib/types";
import { cn, compactIDR, formatDate, formatIDR, relativeTime } from "@/lib/utils";
import {
  ClockIcon,
  CopyIcon,
  EditIcon,
  MailIcon,
  MapPinIcon,
  PackageIcon,
  PhoneIcon,
  PlusIcon,
  UserCheckIcon,
} from "./icons";

type DetailTab = "ringkasan" | "aktivitas" | "pesanan";

export function CustomerDetailModal({
  customer,
  onClose,
  onEdit,
}: {
  customer: Customer | null;
  onClose: () => void;
  onEdit: (customer: Customer) => void;
}) {
  const { orders, activities, users, updateCustomerStatus, addActivity } = useApp();
  const { toast } = useToast();

  const [tab, setTab] = useState<DetailTab>("ringkasan");
  const [actType, setActType] = useState<ActivityType>("follow_up");
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");

  const customerOrders = useMemo(
    () => (customer ? orders.filter((o) => o.customerId === customer.id) : []),
    [orders, customer],
  );

  const customerActivities = useMemo(
    () => (customer ? activities.filter((a) => a.customerId === customer.id) : []),
    [activities, customer],
  );

  const hasPortalAccount = useMemo(
    () =>
      Boolean(
        customer &&
          users.some(
            (u) =>
              u.role === "customer" &&
              (u.customerId === customer.id ||
                u.email.toLowerCase() === customer.email.toLowerCase()),
          ),
      ),
    [users, customer],
  );

  if (!customer) return null;

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${label} disalin ke clipboard.`);
    } catch {
      toast(`${label}: ${value}`, "info");
    }
  };

  const handleStatusChange = (status: CustomerStatus) => {
    if (status === customer.status) return;
    updateCustomerStatus(customer.id, status);
    addActivity({
      customerId: customer.id,
      type: "catatan",
      title: `Status diubah ke ${STATUS_LABEL[status]}`,
      description: `Status kemitraan ${customer.company} diperbarui dari ${STATUS_LABEL[customer.status]} menjadi ${STATUS_LABEL[status]}.`,
    });
    toast(`Status "${customer.name}" diubah menjadi ${STATUS_LABEL[status]}.`);
  };

  const handleAddActivity = (e: FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim()) {
      toast("Judul aktivitas wajib diisi.", "error");
      return;
    }
    addActivity({
      customerId: customer.id,
      type: actType,
      title: actTitle,
      description: actDesc || "Catatan aktivitas ditambahkan.",
    });
    setActTitle("");
    setActDesc("");
    toast("Log aktivitas berhasil dicatat.");
  };

  return (
    <Modal
      open={Boolean(customer)}
      size="lg"
      title="Detail Pelanggan 360°"
      description="Pantau profil, ubah status cepat, catat log follow-up, dan lihat riwayat pesanan."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Tutup
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose();
              onEdit(customer);
            }}
          >
            <EditIcon size={16} />
            Edit Data Pelanggan
          </button>
        </>
      }
    >
      <div className="detail-hero">
        <div className="detail-hero-left">
          <Avatar name={customer.name} id={customer.id} size="lg" />
          <div>
            <h3>{customer.name}</h3>
            <p>{customer.company}</p>
            {hasPortalAccount && (
              <span className="portal-active-tag">
                <UserCheckIcon size={12} />
                Akun Portal Aktif
              </span>
            )}
          </div>
        </div>
        <div className="detail-badges">
          <span className={cn("segment-pill", `segment-${customer.segment}`)}>
            {SEGMENT_LABEL[customer.segment]}
          </span>
          <StatusBadge status={customer.status} />
        </div>
      </div>

      <div className="detail-quick-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => copyText("Email", customer.email)}
        >
          <MailIcon size={14} />
          Salin Email
          <CopyIcon size={12} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => copyText("Nomor Telepon", customer.phone)}
        >
          <PhoneIcon size={14} />
          Salin Telepon
          <CopyIcon size={12} />
        </button>
        <a
          className="btn btn-ghost btn-sm"
          href={`https://wa.me/${customer.phone.replace(/[^\d]/g, "").replace(/^0/, "62")}`}
          target="_blank"
          rel="noreferrer"
        >
          Chat WhatsApp
        </a>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ringkasan"}
          className={cn("tab-btn", tab === "ringkasan" && "active")}
          onClick={() => setTab("ringkasan")}
        >
          Ringkasan & Status
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "aktivitas"}
          className={cn("tab-btn", tab === "aktivitas" && "active")}
          onClick={() => setTab("aktivitas")}
        >
          Log Aktivitas ({customerActivities.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pesanan"}
          className={cn("tab-btn", tab === "pesanan" && "active")}
          onClick={() => setTab("pesanan")}
        >
          Riwayat Pesanan ({customerOrders.length})
        </button>
      </div>

      {tab === "ringkasan" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="detail-info-grid">
            <div className="detail-info-item">
              <span>Nilai Kontrak</span>
              <strong>{formatIDR(customer.value)}</strong>
            </div>
            <div className="detail-info-item">
              <span>Kota & Wilayah</span>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <MapPinIcon size={14} />
                {customer.city}
              </strong>
            </div>
            <div className="detail-info-item">
              <span>Email</span>
              <strong>{customer.email}</strong>
            </div>
            <div className="detail-info-item">
              <span>Telepon</span>
              <strong>{customer.phone}</strong>
            </div>
            <div className="detail-info-item" style={{ gridColumn: "1 / -1" }}>
              <span>Alamat Pengiriman</span>
              <strong>{customer.address || `Wilayah ${customer.city}`}</strong>
            </div>
            <div className="detail-info-item" style={{ gridColumn: "1 / -1" }}>
              <span>Catatan Kerja Sama</span>
              <strong style={{ fontWeight: 500, lineHeight: 1.55 }}>
                {customer.notes || "Belum ada catatan tambahan."}
              </strong>
            </div>
          </div>

          <div className="detail-info-item">
            <span>Ubah Status Cepat</span>
            <div className="status-pills-row">
              {(["aktif", "prospek", "nonaktif"] as CustomerStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={cn("status-switch-btn", customer.status === st && "active")}
                  onClick={() => handleStatusChange(st)}
                >
                  {STATUS_LABEL[st]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "aktivitas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <form onSubmit={handleAddActivity} className="detail-info-item">
            <span style={{ marginBottom: "8px", fontWeight: 600, color: "var(--text)" }}>
              Catat Follow-up atau Aktivitas Baru
            </span>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="act-type">Jenis</label>
                <select
                  id="act-type"
                  value={actType}
                  onChange={(e) => setActType(e.target.value as ActivityType)}
                >
                  {Object.entries(ACTIVITY_LABEL).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="act-title">Ringkasan *</label>
                <input
                  id="act-title"
                  placeholder="Contoh: Follow-up penawaran Q4"
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                />
              </div>
              <div className="field field-full">
                <label htmlFor="act-desc">Detail</label>
                <textarea
                  id="act-desc"
                  rows={2}
                  placeholder="Hasil komunikasi, kebutuhan produk, atau rencana selanjutnya…"
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="submit" className="btn btn-primary btn-sm">
                <PlusIcon size={15} />
                Simpan Aktivitas
              </button>
            </div>
          </form>

          {customerActivities.length === 0 ? (
            <EmptyState
              icon={<ClockIcon size={24} />}
              title="Belum ada log aktivitas"
              description="Tambahkan catatan follow-up atau penawaran pertama untuk pelanggan ini."
            />
          ) : (
            <div className="timeline-list">
              {customerActivities.map((act) => (
                <div key={act.id} className="timeline-item">
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-body">
                    <div className="timeline-head">
                      <strong>{act.title}</strong>
                      <span>{relativeTime(act.createdAt)}</span>
                    </div>
                    <p>{act.description}</p>
                    <div className="timeline-meta">
                      <span>{ACTIVITY_LABEL[act.type]}</span>
                      <span>·</span>
                      <span>Oleh {act.authorName}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "pesanan" && (
        <div>
          {customerOrders.length === 0 ? (
            <EmptyState
              icon={<PackageIcon size={24} />}
              title="Belum ada riwayat pesanan"
              description="Pesanan yang dibuat oleh pelanggan melalui Portal Pelanggan akan tampil di sini."
            />
          ) : (
            <div className="timeline-list">
              {customerOrders.map((order) => (
                <div key={order.id} className="order-card">
                  <div className="order-card-head">
                    <div>
                      <strong>{order.id.toUpperCase()}</strong>
                      <p className="panel-subtitle">
                        Dipesan {formatDate(order.createdAt)} · Diperbarui{" "}
                        {formatDate(order.updatedAt)}
                      </p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <OrderStatusBadge status={order.status} />
                      <strong className="cell-strong">{compactIDR(order.totalAmount ?? 0)}</strong>
                    </div>
                  </div>
                  <div className="order-items-preview">
                    {(order.items ?? []).map((item) => (
                      <span key={item.productId} className="order-item-chip">
                        {item.productName} × {item.qty}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
