"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CustomerFormModal } from "@/components/customer-form-modal";
import { CustomerDetailModal } from "@/components/customer-detail-modal";
import { Avatar, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import {
  SEGMENT_LABEL,
  STATUS_LABEL,
  type Customer,
  type CustomerSegment,
  type CustomerStatus,
} from "@/lib/types";
import { cn, compactIDR, formatDate, formatIDR } from "@/lib/utils";
import {
  AlertIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  EditIcon,
  EyeIcon,
  FilterIcon,
  GridIcon,
  ListIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  TrashIcon,
  UserCheckIcon,
  UsersIcon,
} from "@/components/icons";

const PAGE_SIZE = 8;

type SortKey = "recent" | "name" | "value";
type ViewMode = "table" | "grid";

export default function CustomersPage() {
  const { customers, users, deleteCustomer, isAdmin, isCustomer } = useApp();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"semua" | CustomerStatus>("semua");
  const [segment, setSegment] = useState<"semua" | CustomerSegment>("semua");
  const [cityFilter, setCityFilter] = useState<string>("semua");
  const [sort, setSort] = useState<SortKey>("recent");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search, status, segment, cityFilter, sort]);

  const cities = useMemo(
    () => Array.from(new Set(customers.map((c) => c.city))).sort((a, b) => a.localeCompare(b)),
    [customers],
  );

  const portalCustomerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const u of users) {
      if (u.role === "customer" && u.customerId) ids.add(u.customerId);
    }
    return ids;
  }, [users]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = customers.filter((customer) => {
      const matchesQuery =
        !query ||
        [customer.name, customer.company, customer.email, customer.city, customer.phone]
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesStatus = status === "semua" || customer.status === status;
      const matchesSegment = segment === "semua" || customer.segment === segment;
      const matchesCity = cityFilter === "semua" || customer.city === cityFilter;
      return matchesQuery && matchesStatus && matchesSegment && matchesCity;
    });

    return list.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "value") return b.value - a.value;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [customers, search, status, segment, cityFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const summary = useMemo(
    () => ({
      count: filtered.length,
      value: filtered.reduce((sum, c) => sum + c.value, 0),
      aktif: filtered.filter((c) => c.status === "aktif").length,
    }),
    [filtered],
  );

  const viewingCustomer = useMemo(
    () => (viewing ? customers.find((c) => c.id === viewing.id) ?? null : null),
    [viewing, customers],
  );

  if (isCustomer) {
    return (
      <AppShell title="Pelanggan" subtitle="Halaman khusus tim internal Ecco Frozen Food.">
        <div className="panel">
          <EmptyState
            icon={<ShieldIcon size={26} />}
            title="Halaman khusus tim CRM"
            description="Anda sedang masuk menggunakan akun Portal Pelanggan. Silakan gunakan menu Katalog Produk atau Pesanan Saya."
            action={
              <Link href="/dashboard" className="btn btn-primary btn-sm">
                Kembali ke Portal Saya
              </Link>
            }
          />
        </div>
      </AppShell>
    );
  }

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setFormOpen(true);
  };

  const handleDelete = () => {
    if (!deleting) return;
    deleteCustomer(deleting.id);
    toast(`Pelanggan "${deleting.name}" telah dihapus.`, "info");
    setDeleting(null);
  };

  const exportCsv = () => {
    const header = ["Nama", "Perusahaan", "Email", "Telepon", "Kota", "Segmen", "Status", "Nilai", "Catatan"];
    const lines = filtered.map((c) =>
      [
        c.name,
        c.company,
        c.email,
        c.phone,
        c.city,
        SEGMENT_LABEL[c.segment],
        STATUS_LABEL[c.status],
        String(c.value),
        c.notes.replace(/\n/g, " "),
      ]
        .map((value) => `"${value.replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([`\uFEFF${[header.join(","), ...lines].join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ecco-crm-pelanggan-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`${filtered.length} data pelanggan diekspor ke CSV.`);
  };

  return (
    <AppShell
      title="Pelanggan"
      subtitle="Kelola data pelanggan, status kerja sama, log follow-up, dan nilai kontrak."
      actions={
        <>
          <div className="view-toggle" role="group" aria-label="Mode tampilan">
            <button
              type="button"
              className={cn("view-toggle-btn", viewMode === "table" && "active")}
              onClick={() => setViewMode("table")}
            >
              <ListIcon size={15} />
              Tabel
            </button>
            <button
              type="button"
              className={cn("view-toggle-btn", viewMode === "grid" && "active")}
              onClick={() => setViewMode("grid")}
            >
              <GridIcon size={15} />
              Kartu
            </button>
          </div>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            <DownloadIcon size={18} />
            Ekspor CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <PlusIcon size={18} />
            Tambah Pelanggan
          </button>
        </>
      }
    >
      <section className="mini-stats">
        <div className="mini-stat">
          <span className="mini-stat-label">Hasil filter</span>
          <strong>{summary.count} pelanggan</strong>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">Pelanggan aktif</span>
          <strong>{summary.aktif} pelanggan</strong>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">Total nilai</span>
          <strong>{formatIDR(summary.value)}</strong>
        </div>
      </section>

      <section className="panel panel-table">
        <div className="table-toolbar">
          <div className="search-box">
            <SearchIcon size={18} />
            <input
              type="search"
              placeholder="Cari nama, perusahaan, email, atau kota…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari pelanggan"
            />
          </div>

          <div className="toolbar-filters">
            <span className="filter-icon" aria-hidden="true">
              <FilterIcon size={16} />
            </span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
              aria-label="Filter status"
            >
              <option value="semua">Semua status</option>
              {Object.entries(STATUS_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={segment}
              onChange={(event) => setSegment(event.target.value as typeof segment)}
              aria-label="Filter segmen"
            >
              <option value="semua">Semua segmen</option>
              {Object.entries(SEGMENT_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(event) => setCityFilter(event.target.value)}
              aria-label="Filter kota"
            >
              <option value="semua">Semua kota</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              aria-label="Urutkan"
            >
              <option value="recent">Terbaru diperbarui</option>
              <option value="name">Nama A–Z</option>
              <option value="value">Nilai tertinggi</option>
            </select>
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<UsersIcon size={26} />}
            title="Pelanggan tidak ditemukan"
            description="Coba ubah kata kunci pencarian atau filter yang digunakan, atau tambahkan pelanggan baru."
          />
        ) : (
          <>
            {viewMode === "table" ? (
              <div className="table-wrap">
                <table className="data-table data-table-lg">
                  <thead>
                    <tr>
                      <th>Pelanggan</th>
                      <th>Kontak</th>
                      <th>Kota</th>
                      <th>Segmen</th>
                      <th>Status</th>
                      <th className="cell-right">Nilai</th>
                      <th>Diperbarui</th>
                      <th className="cell-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((customer) => (
                      <tr
                        key={customer.id}
                        className="clickable-row"
                        onClick={() => setViewing(customer)}
                      >
                        <td>
                          <div className="person-cell">
                            <Avatar name={customer.name} id={customer.id} size="md" />
                            <div>
                              <span className="person-name">{customer.name}</span>
                              <span className="person-sub">{customer.company}</span>
                              {portalCustomerIds.has(customer.id) && (
                                <span className="portal-active-tag">
                                  <UserCheckIcon size={11} />
                                  Portal Aktif
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="contact-cell">
                            <span>
                              <MailIcon size={14} />
                              {customer.email}
                            </span>
                            <span>
                              <PhoneIcon size={14} />
                              {customer.phone}
                            </span>
                          </div>
                        </td>
                        <td className="cell-muted">{customer.city}</td>
                        <td>
                          <span className={cn("segment-pill", `segment-${customer.segment}`)}>
                            {SEGMENT_LABEL[customer.segment]}
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={customer.status} />
                        </td>
                        <td className="cell-right cell-strong">{compactIDR(customer.value)}</td>
                        <td className="cell-muted">{formatDate(customer.updatedAt)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Detail 360°"
                              aria-label={`Detail ${customer.name}`}
                              onClick={() => setViewing(customer)}
                            >
                              <EyeIcon size={16} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit pelanggan"
                              aria-label={`Edit ${customer.name}`}
                              onClick={() => openEdit(customer)}
                            >
                              <EditIcon size={16} />
                            </button>
                            <button
                              type="button"
                              className="icon-button icon-button-danger"
                              title={isAdmin ? "Hapus pelanggan" : "Hanya admin dapat menghapus"}
                              aria-label={`Hapus ${customer.name}`}
                              disabled={!isAdmin}
                              onClick={() => setDeleting(customer)}
                            >
                              <TrashIcon size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="customer-card-grid">
                {rows.map((customer) => (
                  <article
                    key={customer.id}
                    className="customer-card clickable-row"
                    onClick={() => setViewing(customer)}
                  >
                    <div className="customer-card-top">
                      <div className="person-cell">
                        <Avatar name={customer.name} id={customer.id} size="md" />
                        <div>
                          <span className="person-name">{customer.name}</span>
                          <span className="person-sub">{customer.company}</span>
                        </div>
                      </div>
                      <StatusBadge status={customer.status} />
                    </div>

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span className={cn("segment-pill", `segment-${customer.segment}`)}>
                        {SEGMENT_LABEL[customer.segment]}
                      </span>
                      {portalCustomerIds.has(customer.id) && (
                        <span className="portal-active-tag" style={{ marginTop: 0 }}>
                          <UserCheckIcon size={11} />
                          Portal Aktif
                        </span>
                      )}
                    </div>

                    <div className="customer-card-meta">
                      <span>
                        <MailIcon size={13} />
                        {customer.email}
                      </span>
                      <span>
                        <PhoneIcon size={13} />
                        {customer.phone}
                      </span>
                      <span>
                        <MapPinIcon size={13} />
                        {customer.city}
                      </span>
                    </div>

                    <div className="customer-card-foot" onClick={(e) => e.stopPropagation()}>
                      <div>
                        <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                          Nilai Kontrak
                        </span>
                        <strong className="cell-strong">{compactIDR(customer.value)}</strong>
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button"
                          title="Detail 360°"
                          onClick={() => setViewing(customer)}
                        >
                          <EyeIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          title="Edit pelanggan"
                          onClick={() => openEdit(customer)}
                        >
                          <EditIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button-danger"
                          title={isAdmin ? "Hapus pelanggan" : "Hanya admin dapat menghapus"}
                          disabled={!isAdmin}
                          onClick={() => setDeleting(customer)}
                        >
                          <TrashIcon size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="table-footer">
              <p className="table-info">
                Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)} dari {filtered.length} pelanggan
              </p>
              <div className="pagination">
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Halaman sebelumnya"
                  disabled={currentPage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeftIcon size={17} />
                </button>
                {Array.from({ length: totalPages }).map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    className={cn("page-number", currentPage === index + 1 && "page-number-active")}
                    onClick={() => setPage(index + 1)}
                  >
                    {index + 1}
                  </button>
                ))}
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Halaman berikutnya"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRightIcon size={17} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <CustomerFormModal
        open={formOpen}
        initial={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(name, isEdit) => {
          setFormOpen(false);
          toast(
            isEdit
              ? `Data pelanggan "${name}" berhasil diperbarui.`
              : `Pelanggan "${name}" berhasil ditambahkan.`,
          );
        }}
      />

      <CustomerDetailModal
        customer={viewingCustomer}
        onClose={() => setViewing(null)}
        onEdit={(c) => openEdit(c)}
      />

      <Modal
        open={Boolean(deleting)}
        size="sm"
        title="Hapus pelanggan?"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDeleting(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              Ya, Hapus
            </button>
          </>
        }
      >
        {deleting && (
          <div className="confirm-body">
            <span className="confirm-icon">
              <AlertIcon size={22} />
            </span>
            <p>
              Data <strong>{deleting.name}</strong> dari <strong>{deleting.company}</strong> akan
              dihapus permanen dari perangkat ini. Tindakan ini tidak dapat dibatalkan.
            </p>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
