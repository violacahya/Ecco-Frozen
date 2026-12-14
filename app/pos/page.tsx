"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/toast";
import { useApp } from "@/lib/app-context";
import { formatIDR } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  addShiftCashMovement,
  checkoutPos,
  closePosShift,
  getCategories,
  getOpenPosShift,
  getPosSales,
  getProducts,
  getShiftCashMovements,
  openPosShift,
  voidPosSale,
} from "@/lib/supabase/service";
import type {
  CategoryRow,
  DiscountType,
  PosCheckoutInput,
  PosSaleWithItems,
  PosShiftCashMovementRow,
  PosShiftRow,
  ProductWithInventory,
} from "@/lib/supabase/database.types";
import { frozenToProductWithInventory } from "@/lib/demo";
import {
  calcDiscountAmount,
  calcPosTotals,
  formatReceiptText,
  getExpiryInfo,
  toWhatsAppNumber,
} from "@/lib/pos-utils";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  MessageIcon,
  PackageIcon,
  PauseIcon,
  PlayIcon,
  PrinterIcon,
  QrCodeIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  TagIcon,
  TrashIcon,
  WalletIcon,
} from "@/components/icons";
import { EmptyState, Modal, Spinner } from "@/components/ui";

interface PosCartItem {
  product: ProductWithInventory;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
}

interface HeldCartItem {
  productId: string;
  name: string;
  unit: string;
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
}

interface HeldCart {
  id: string;
  label: string;
  customerName: string;
  customerPhone: string;
  items: HeldCartItem[];
  createdAt: string;
}

const HELD_KEY = "ecco_pos_held_carts_v1";

function localDateKey(iso: string): string {
  const d = new Date(iso);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function readHeldCarts(): HeldCart[] {
  try {
    const raw = window.localStorage.getItem(HELD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HeldCart[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHeldCarts(items: HeldCart[]) {
  try {
    window.localStorage.setItem(HELD_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan browser penuh.
  }
}

export default function PosCashierPage() {
  const {
    currentUser,
    isAdmin,
    isStaff,
    refreshDbProducts,
    settings,
    products: demoProducts,
    demoCategories,
    posSales: demoPosSales,
    posShifts: demoShifts,
    shiftCashMovements: demoShiftMovements,
    checkoutPosDemo,
    voidPosSaleDemo,
    openPosShiftDemo,
    closePosShiftDemo,
    addShiftCashMovementDemo,
  } = useApp();
  const { toast } = useToast();
  const configured = isSupabaseConfigured();

  const [activeTab, setActiveTab] = useState<"pos" | "history">("pos");
  const [dbProductsState, setDbProductsState] = useState<ProductWithInventory[]>([]);
  const [dbCategoriesState, setDbCategoriesState] = useState<CategoryRow[]>([]);
  const [salesHistory, setSalesHistory] = useState<PosSaleWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // POS State
  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState("semua");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"tunai" | "transfer" | "qris">("tunai");
  const [cashGiven, setCashGiven] = useState<number>(0);
  const [txDiscountType, setTxDiscountType] = useState<DiscountType>("nominal");
  const [txDiscountValue, setTxDiscountValue] = useState<number>(0);
  const [submittingSale, setSubmittingSale] = useState(false);

  // Receipt Modal State
  const [receiptSale, setReceiptSale] = useState<PosSaleWithItems | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Hold / park cart
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [showHeldModal, setShowHeldModal] = useState(false);

  // Shift kasir
  const [currentShift, setCurrentShift] = useState<PosShiftRow | null>(null);
  const [shiftMovements, setShiftMovements] = useState<PosShiftCashMovementRow[]>([]);
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [openingCash, setOpeningCash] = useState<number>(0);
  const [openingShift, setOpeningShift] = useState(false);
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [closingCash, setClosingCash] = useState<number>(0);
  const [closingNotes, setClosingNotes] = useState("");
  const [closingShift, setClosingShift] = useState(false);
  const [showPettyModal, setShowPettyModal] = useState(false);
  const [pettyType, setPettyType] = useState<"in" | "out">("out");
  const [pettyAmount, setPettyAmount] = useState<number>(0);
  const [pettyNotes, setPettyNotes] = useState("");
  const [savingPetty, setSavingPetty] = useState(false);

  // Riwayat filter & void
  const [historySearch, setHistorySearch] = useState("");
  const [historyDateFrom, setHistoryDateFrom] = useState("");
  const [historyDateTo, setHistoryDateTo] = useState("");
  const [voidTarget, setVoidTarget] = useState<PosSaleWithItems | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidConfirmed, setVoidConfirmed] = useState(false);
  const [voiding, setVoiding] = useState(false);

  const receiptRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const products = useMemo<ProductWithInventory[]>(() => {
    if (configured) return dbProductsState;
    return demoProducts.map((product) =>
      frozenToProductWithInventory(product, demoCategories),
    );
  }, [configured, dbProductsState, demoProducts, demoCategories]);

  const categories = configured ? dbCategoriesState : demoCategories;

  useEffect(() => {
    setHeldCarts(readHeldCarts());
  }, []);

  const loadData = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        getProducts(false),
        getCategories(),
      ]);
      setDbProductsState(prods);
      setDbCategoriesState(cats);
    } catch (err) {
      console.error(err);
      toast("Gagal memuat produk untuk POS", "error");
    } finally {
      setLoading(false);
    }
  }, [configured, toast]);

  const loadHistory = useCallback(async () => {
    if (!configured) {
      setSalesHistory(demoPosSales);
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    try {
      const sales = await getPosSales(200);
      setSalesHistory(sales);
    } catch (err) {
      console.error(err);
      toast("Gagal memuat riwayat transaksi POS", "error");
    } finally {
      setLoadingHistory(false);
    }
  }, [configured, demoPosSales, toast]);

  const loadShift = useCallback(async () => {
    if (!currentUser) return;
    if (!configured) {
      const open =
        demoShifts.find(
          (shift) =>
            shift.status === "open" && shift.cashier_id === currentUser.id,
        ) ?? null;
      setCurrentShift(open);
      setShiftMovements(
        open
          ? demoShiftMovements.filter((movement) => movement.shift_id === open.id)
          : [],
      );
      return;
    }
    try {
      const open = await getOpenPosShift(currentUser.id);
      setCurrentShift(open);
      setShiftMovements(open ? await getShiftCashMovements(open.id) : []);
    } catch (err) {
      console.error(err);
    }
  }, [configured, currentUser, demoShifts, demoShiftMovements]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!configured) {
      setSalesHistory(demoPosSales);
    }
  }, [configured, demoPosSales]);

  useEffect(() => {
    loadHistory();
  }, [activeTab, loadHistory]);

  useEffect(() => {
    loadShift();
  }, [loadShift]);

  // Calculations
  const totals = useMemo(
    () =>
      calcPosTotals(
        cart.map((item) => ({
          price: item.product.price,
          quantity: item.quantity,
          discountType: item.discountType,
          discountValue: item.discountValue,
        })),
        txDiscountType,
        txDiscountValue,
        settings.taxEnabled,
        settings.taxPercent,
      ),
    [
      cart,
      txDiscountType,
      txDiscountValue,
      settings.taxEnabled,
      settings.taxPercent,
    ],
  );

  const totalAmount = totals.totalAmount;

  const changeAmount = useMemo(() => {
    if (paymentMethod !== "tunai") return 0;
    return Math.max(0, cashGiven - totalAmount);
  }, [paymentMethod, cashGiven, totalAmount]);

  // Cart operations
  const addToCart = useCallback(
    (product: ProductWithInventory) => {
      if (product.stock <= 0) {
        toast(`Stok '${product.name}' sudah habis`, "error");
        return;
      }

      setCart((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) {
            toast(
              `Stok hanya tersisa ${product.stock} ${product.unit}`,
              "warning",
            );
            return prev;
          }
          return prev.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: item.quantity + 1 }
              : item,
          );
        }
        return [
          ...prev,
          {
            product,
            quantity: 1,
            discountType: "nominal" as DiscountType,
            discountValue: 0,
          },
        ];
      });
    },
    [toast],
  );

  const updateQuantity = useCallback(
    (productId: string, qty: number) => {
      const item = cart.find((i) => i.product.id === productId);
      if (!item) return;

      if (qty <= 0) {
        setCart((prev) => prev.filter((i) => i.product.id !== productId));
        return;
      }

      let nextQty = Math.floor(qty);
      if (nextQty > item.product.stock) {
        toast(
          `Maksimal stok tersedia adalah ${item.product.stock} ${item.product.unit}`,
          "warning",
        );
        nextQty = item.product.stock;
      }

      setCart((prev) =>
        prev.map((i) =>
          i.product.id === productId ? { ...i, quantity: nextQty } : i,
        ),
      );
    },
    [cart, toast],
  );

  const updateItemDiscount = useCallback(
    (productId: string, patch: { discountType?: DiscountType; discountValue?: number }) => {
      setCart((prev) =>
        prev.map((item) =>
          item.product.id === productId ? { ...item, ...patch } : item,
        ),
      );
    },
    [],
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setCashGiven(0);
    setCustomerName("");
    setCustomerPhone("");
    setTxDiscountType("nominal");
    setTxDiscountValue(0);
  }, []);

  const setQuickCash = (amount: number) => {
    setCashGiven(amount);
  };

  // Hold / park cart
  const persistHeld = useCallback((next: HeldCart[]) => {
    setHeldCarts(next);
    writeHeldCarts(next);
  }, []);

  const handleHoldCart = () => {
    if (cart.length === 0) {
      toast("Keranjang kosong, tidak ada yang bisa ditahan", "warning");
      return;
    }
    const held: HeldCart = {
      id: `hold_${Date.now().toString(36)}`,
      label: customerName.trim() || `Antrean #${heldCarts.length + 1}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: cart.map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        unit: item.product.unit,
        price: item.product.price,
        quantity: item.quantity,
        discountType: item.discountType,
        discountValue: item.discountValue,
      })),
      createdAt: new Date().toISOString(),
    };
    persistHeld([held, ...heldCarts]);
    clearCart();
    toast(`Transaksi '${held.label}' ditahan. Panggil kembali dari tombol Antrean.`, "success");
  };

  const handleRecallHeld = (held: HeldCart) => {
    const recalled: PosCartItem[] = [];
    const skipped: string[] = [];
    for (const item of held.items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product || product.stock <= 0) {
        skipped.push(item.name);
        continue;
      }
      const qty = Math.min(item.quantity, product.stock);
      if (qty < item.quantity) {
        toast(
          `Jumlah '${product.name}' disesuaikan menjadi ${qty} ${product.unit} mengikuti stok.`,
          "warning",
        );
      }
      recalled.push({
        product,
        quantity: qty,
        discountType: item.discountType,
        discountValue: item.discountValue,
      });
    }
    if (recalled.length === 0) {
      toast("Produk pada transaksi yang ditahan sudah tidak tersedia.", "error");
      return;
    }
    setCart(recalled);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone);
    persistHeld(heldCarts.filter((h) => h.id !== held.id));
    setShowHeldModal(false);
    if (skipped.length > 0) {
      toast(`Sebagian produk dilewati: ${skipped.join(", ")}`, "warning");
    } else {
      toast(`Transaksi '${held.label}' dipanggil kembali.`, "success");
    }
  };

  const handleDeleteHeld = (heldId: string) => {
    persistHeld(heldCarts.filter((h) => h.id !== heldId));
    toast("Antrean yang ditahan dihapus.", "info");
  };

  // Shift recap (live)
  const shiftRecap = useMemo(() => {
    if (!currentShift) {
      return {
        cashSales: 0,
        transferSales: 0,
        qrisSales: 0,
        pettyIn: 0,
        pettyOut: 0,
        expectedCash: 0,
        difference: 0,
      };
    }
    const openedAt = new Date(currentShift.opened_at).getTime();
    const relevantSales = salesHistory.filter(
      (sale) =>
        sale.status !== "void" &&
        (sale.shift_id === currentShift.id ||
          (!sale.shift_id &&
            sale.cashier_id === currentShift.cashier_id &&
            new Date(sale.created_at).getTime() >= openedAt)),
    );
    let cashSales = 0;
    let transferSales = 0;
    let qrisSales = 0;
    for (const sale of relevantSales) {
      if (sale.payment_method === "tunai") cashSales += sale.total_amount;
      else if (sale.payment_method === "transfer") transferSales += sale.total_amount;
      else if (sale.payment_method === "qris") qrisSales += sale.total_amount;
    }
    const pettyIn = shiftMovements
      .filter((m) => m.type === "in")
      .reduce((sum, m) => sum + m.amount, 0);
    const pettyOut = shiftMovements
      .filter((m) => m.type === "out")
      .reduce((sum, m) => sum + m.amount, 0);
    const expectedCash =
      currentShift.opening_cash + cashSales + pettyIn - pettyOut;
    const difference = closingCash - expectedCash;
    return {
      cashSales,
      transferSales,
      qrisSales,
      pettyIn,
      pettyOut,
      expectedCash,
      difference,
    };
  }, [currentShift, salesHistory, shiftMovements, closingCash]);

  // Shift handlers
  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setOpeningShift(true);
    try {
      const payload = {
        cashierId: currentUser.id,
        cashierName: currentUser.name,
        openingCash: Math.max(0, Number(openingCash) || 0),
      };
      const res = configured
        ? await openPosShift(payload)
        : await openPosShiftDemo(payload);
      if (!res.ok || !res.shift) {
        toast(res.error || "Gagal membuka shift kasir", "error");
      } else {
        setCurrentShift(res.shift);
        setShiftMovements([]);
        setShowOpenShiftModal(false);
        setOpeningCash(0);
        toast(`Shift ${res.shift.shift_number} dibuka. Selamat bekerja!`, "success");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Terjadi kesalahan", "error");
    } finally {
      setOpeningShift(false);
    }
  };

  const handleAddPettyCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentShift || !currentUser) return;
    if (Number(pettyAmount) <= 0) {
      toast("Nominal kas kecil harus lebih dari 0", "error");
      return;
    }
    setSavingPetty(true);
    try {
      const payload = {
        shiftId: currentShift.id,
        cashierId: currentUser.id,
        type: pettyType,
        amount: Number(pettyAmount),
        notes: pettyNotes.trim(),
      };
      const res = configured
        ? await addShiftCashMovement(payload)
        : await addShiftCashMovementDemo(payload);
      if (!res.ok) {
        toast(res.error || "Gagal mencatat kas kecil", "error");
      } else {
        if (res.movement) {
          setShiftMovements((prev) => [...prev, res.movement!]);
        }
        setShowPettyModal(false);
        setPettyAmount(0);
        setPettyNotes("");
        toast(
          `Kas ${pettyType === "in" ? "masuk" : "keluar"} Rp ${Number(pettyAmount).toLocaleString("id-ID")} dicatat.`,
          "success",
        );
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Terjadi kesalahan", "error");
    } finally {
      setSavingPetty(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentShift) return;
    setClosingShift(true);
    try {
      const payload = {
        shiftId: currentShift.id,
        closingCash: Math.max(0, Number(closingCash) || 0),
        notes: closingNotes.trim(),
      };
      const res = configured
        ? await closePosShift(payload)
        : await closePosShiftDemo(payload);
      if (!res.ok || !res.shift) {
        toast(res.error || "Gagal menutup shift kasir", "error");
      } else {
        const diff = res.shift.difference ?? 0;
        setShowCloseShiftModal(false);
        setCurrentShift(null);
        setShiftMovements([]);
        setClosingCash(0);
        setClosingNotes("");
        toast(
          diff === 0
            ? "Shift ditutup. Uang fisik sesuai dengan sistem."
            : `Shift ditutup. Selisih kas: ${formatIDR(diff)}`,
          diff === 0 ? "success" : "warning",
        );
        if (configured) {
          await loadHistory();
          await loadData();
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Terjadi kesalahan", "error");
    } finally {
      setClosingShift(false);
    }
  };

  // Submit checkout POS
  const handleProcessSale = useCallback(async () => {
    if (cart.length === 0) {
      toast("Keranjang belanja kasir masih kosong", "error");
      return;
    }
    if (!currentShift) {
      toast("Silakan buka shift kasir terlebih dahulu.", "warning");
      setShowOpenShiftModal(true);
      return;
    }
    if (paymentMethod === "tunai" && cashGiven < totalAmount) {
      toast(
        `Uang pembayaran kurang Rp ${(totalAmount - cashGiven).toLocaleString("id-ID")}`,
        "error",
      );
      return;
    }
    if (submittingSale) return;

    setSubmittingSale(true);
    try {
      const payload: PosCheckoutInput = {
        cashierId: currentUser?.id || "stf_001",
        cashierName: currentUser?.name || "Kasir Ecco",
        paymentMethod,
        amountPaid: paymentMethod === "tunai" ? cashGiven : totalAmount,
        customerName: customerName.trim() || "Pelanggan Umum",
        customerPhone: customerPhone.trim() || undefined,
        shiftId: currentShift.id,
        discountType: txDiscountType,
        discountValue: Number(txDiscountValue) || 0,
        taxEnabled: settings.taxEnabled,
        taxPercent: settings.taxPercent,
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          discountType: item.discountType,
          discountValue: Number(item.discountValue) || 0,
        })),
      };

      const res = configured
        ? await checkoutPos(payload)
        : await checkoutPosDemo(payload);

      if (!res.ok || !res.sale) {
        toast(res.error || "Gagal memproses transaksi kasir", "error");
      } else {
        toast("Transaksi berhasil! Stok diperbarui otomatis.", "success");
        setReceiptSale(res.sale);
        setShowReceiptModal(true);
        clearCart();
        if (configured) {
          await loadData();
          await loadHistory();
          await refreshDbProducts();
        }
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Terjadi kesalahan",
        "error",
      );
    } finally {
      setSubmittingSale(false);
    }
  }, [
    cart,
    currentShift,
    paymentMethod,
    cashGiven,
    totalAmount,
    currentUser,
    customerName,
    customerPhone,
    txDiscountType,
    txDiscountValue,
    settings.taxEnabled,
    settings.taxPercent,
    submittingSale,
    configured,
    checkoutPosDemo,
    clearCart,
    loadData,
    loadHistory,
    refreshDbProducts,
    toast,
  ]);

  // Keyboard shortcuts: F2 fokus pencarian/scan, F9 proses bayar, Esc ditangani Modal
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        if (activeTab === "pos") {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      } else if (event.key === "F9") {
        if (
          activeTab === "pos" &&
          !showReceiptModal &&
          !showOpenShiftModal &&
          !showCloseShiftModal &&
          !showPettyModal &&
          !showHeldModal &&
          !voidTarget
        ) {
          event.preventDefault();
          void handleProcessSale();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    handleProcessSale,
    showReceiptModal,
    showOpenShiftModal,
    showCloseShiftModal,
    showPettyModal,
    showHeldModal,
    voidTarget,
  ]);

  // Void / retur transaksi
  const handleVoidSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    if (!voidReason.trim()) {
      toast("Alasan pembatalan wajib diisi", "error");
      return;
    }
    if (!isAdmin && !voidConfirmed) {
      toast("Centang konfirmasi terlebih dahulu untuk melanjutkan.", "warning");
      return;
    }
    setVoiding(true);
    try {
      const voidedBy = currentUser?.name || "Kasir";
      const res = configured
        ? await voidPosSale(voidTarget.id, voidReason.trim(), voidedBy)
        : await voidPosSaleDemo(voidTarget.id, voidReason.trim(), voidedBy);
      if (!res.ok) {
        toast(res.error || "Gagal membatalkan transaksi", "error");
      } else {
        toast(
          `Transaksi ${voidTarget.sale_number} dibatalkan. Stok produk dikembalikan otomatis.`,
          "success",
        );
        setVoidTarget(null);
        setVoidReason("");
        setVoidConfirmed(false);
        if (configured) {
          await loadHistory();
          await loadData();
          await refreshDbProducts();
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Terjadi kesalahan", "error");
    } finally {
      setVoiding(false);
    }
  };

  // Print & WhatsApp
  const handlePrint = () => {
    window.print();
  };

  const handleSendWhatsApp = () => {
    if (!receiptSale) return;
    const text = formatReceiptText(receiptSale, settings);
    const phone = toWhatsAppNumber(receiptSale.customer_phone || "");
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Filtered products for catalog
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchName = p.name.toLowerCase().includes(q);
        const matchCat = p.category?.name.toLowerCase().includes(q) ?? false;
        const matchSku = (p.sku || "").toLowerCase().includes(q);
        const matchBarcode = (p.barcode || "").toLowerCase().includes(q);
        const matchSlug = (p.slug || "").toLowerCase().includes(q);
        if (!matchName && !matchCat && !matchSku && !matchBarcode && !matchSlug) {
          return false;
        }
      }
      if (selectedCat !== "semua" && p.category_id !== selectedCat) {
        return false;
      }
      return true;
    });
  }, [products, search, selectedCat]);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === q) ||
        (p.sku && p.sku.toLowerCase() === q) ||
        p.slug.toLowerCase() === q,
    );
    if (exact) {
      event.preventDefault();
      addToCart(exact);
      setSearch("");
      toast(`${exact.name} ditambahkan dari scan barcode.`, "success");
    }
  };

  const filteredSales = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return salesHistory.filter((sale) => {
      if (q) {
        const haystack = [
          sale.sale_number,
          sale.customer_name || "",
          sale.cashier_name,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      const day = localDateKey(sale.created_at);
      if (historyDateFrom && day < historyDateFrom) return false;
      if (historyDateTo && day > historyDateTo) return false;
      return true;
    });
  }, [salesHistory, historySearch, historyDateFrom, historyDateTo]);

  if (!isAdmin && !isStaff) {
    return (
      <AppShell
        title="Akses Terbatas"
        subtitle="Hanya staf atau admin yang dapat menggunakan aplikasi kasir."
      >
        <EmptyState
          icon={<ShieldIcon size={36} />}
          title="Akses Ditolak"
          description="Anda tidak memiliki wewenang untuk membuka modul Point of Sale (POS)."
        />
      </AppShell>
    );
  }

  const receiptSubtotal = receiptSale
    ? receiptSale.subtotal ??
      receiptSale.total_amount -
        (receiptSale.tax_amount || 0) +
        (receiptSale.discount_amount || 0)
    : 0;

  return (
    <AppShell
      title="Aplikasi Kasir POS (Point of Sale)"
      subtitle="Sistem kasir offline & takeaway Ecco Frozen Food terhubung langsung dengan inventaris database."
      actions={
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`button ${activeTab === "pos" ? "button-primary" : "button-outline"}`}
            onClick={() => setActiveTab("pos")}
          >
            <WalletIcon size={16} />
            <span>Kasir Aktif</span>
          </button>
          <button
            type="button"
            className={`button ${activeTab === "history" ? "button-primary" : "button-outline"}`}
            onClick={() => setActiveTab("history")}
          >
            <ClockIcon size={16} />
            <span>Riwayat Transaksi</span>
          </button>
        </div>
      }
    >
      {activeTab === "history" ? (
        /* TAB RIWAYAT TRANSAKSI POS */
        <div className="card">
          <div
            style={{
              padding: "1rem 1.25rem",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "1rem",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: "1.05rem" }}>
                Riwayat Transaksi Penjualan Kasir (POS)
              </h3>
              <p
                style={{
                  margin: "0.2rem 0 0",
                  fontSize: "0.85rem",
                  color: "var(--text-muted)",
                }}
              >
                Cari nomor transaksi/pelanggan, filter tanggal, cetak ulang struk, atau void transaksi.
              </p>
            </div>
            <button
              type="button"
              className="button button-outline"
              onClick={loadHistory}
              disabled={loadingHistory}
            >
              <RefreshIcon size={16} />
              <span>Segarkan</span>
            </button>
          </div>

          <div
            style={{
              padding: "0.85rem 1.25rem",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              gap: "0.75rem",
              flexWrap: "wrap",
              alignItems: "flex-end",
            }}
          >
            <div style={{ flex: "1 1 220px", position: "relative" }}>
              <span
                style={{
                  position: "absolute",
                  left: "0.75rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                }}
              >
                <SearchIcon size={16} />
              </span>
              <input
                type="text"
                className="input"
                style={{ paddingLeft: "2.25rem", width: "100%" }}
                placeholder="Cari nomor transaksi atau nama pelanggan..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" style={{ marginBottom: "0.25rem" }}>
                Dari Tanggal
              </label>
              <input
                type="date"
                className="input"
                value={historyDateFrom}
                onChange={(e) => setHistoryDateFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" style={{ marginBottom: "0.25rem" }}>
                Sampai Tanggal
              </label>
              <input
                type="date"
                className="input"
                value={historyDateTo}
                onChange={(e) => setHistoryDateTo(e.target.value)}
              />
            </div>
            {(historySearch || historyDateFrom || historyDateTo) && (
              <button
                type="button"
                className="button button-outline"
                onClick={() => {
                  setHistorySearch("");
                  setHistoryDateFrom("");
                  setHistoryDateTo("");
                }}
              >
                Reset Filter
              </button>
            )}
          </div>

          {loadingHistory ? (
            <div style={{ padding: "3rem", textAlign: "center" }}>
              <Spinner />
              <p style={{ marginTop: "0.5rem", color: "var(--text-muted)" }}>
                Memuat riwayat transaksi kasir...
              </p>
            </div>
          ) : filteredSales.length === 0 ? (
            <EmptyState
              icon={<WalletIcon size={36} />}
              title="Belum Ada Transaksi POS"
              description={
                salesHistory.length === 0
                  ? "Belum ada transaksi kasir yang tercatat. Silakan lakukan transaksi baru di tab 'Kasir Aktif'."
                  : "Tidak ada transaksi yang cocok dengan pencarian atau filter tanggal Anda."
              }
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>No. Transaksi</th>
                    <th>Waktu</th>
                    <th>Kasir</th>
                    <th>Pelanggan</th>
                    <th>Metode</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSales.map((s) => (
                    <tr key={s.id} style={{ opacity: s.status === "void" ? 0.65 : 1 }}>
                      <td style={{ fontWeight: 600 }}>{s.sale_number}</td>
                      <td style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                        {new Date(s.created_at).toLocaleString("id-ID")}
                      </td>
                      <td>{s.cashier_name}</td>
                      <td>{s.customer_name || "Pelanggan Umum"}</td>
                      <td>
                        <span
                          className={`badge ${
                            s.payment_method === "tunai"
                              ? "badge-aktif"
                              : s.payment_method === "qris"
                              ? "badge-warning"
                              : "badge-diproses"
                          }`}
                          style={{ textTransform: "uppercase" }}
                        >
                          {s.payment_method}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: "var(--accent)" }}>
                        <div>{formatIDR(s.total_amount)}</div>
                        {((s.discount_amount || 0) > 0 || (s.tax_amount || 0) > 0) && (
                          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 500 }}>
                            {s.discount_amount > 0 ? `Diskon ${formatIDR(s.discount_amount)}` : ""}
                            {s.discount_amount > 0 && s.tax_amount > 0 ? " · " : ""}
                            {s.tax_amount > 0 ? `PPN ${formatIDR(s.tax_amount)}` : ""}
                          </div>
                        )}
                      </td>
                      <td>
                        {s.status === "void" ? (
                          <span className="badge badge-void">VOID</span>
                        ) : (
                          <span className="badge badge-success">SELESAI</span>
                        )}
                        {s.status === "void" && s.void_reason && (
                          <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                            {s.void_reason}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div
                          style={{
                            display: "inline-flex",
                            gap: "0.35rem",
                            alignItems: "center",
                            flexWrap: "wrap",
                            justifyContent: "flex-end",
                          }}
                        >
                          <button
                            type="button"
                            className="button button-outline"
                            style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem" }}
                            onClick={() => {
                              setReceiptSale(s);
                              setShowReceiptModal(true);
                            }}
                          >
                            <PrinterIcon size={13} />
                            <span>Struk</span>
                          </button>
                          <button
                            type="button"
                            className="button button-outline"
                            style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem" }}
                            onClick={() => {
                              const text = formatReceiptText(s, settings);
                              const phone = toWhatsAppNumber(s.customer_phone || "");
                              const url = phone
                                ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
                                : `https://wa.me/?text=${encodeURIComponent(text)}`;
                              window.open(url, "_blank", "noopener,noreferrer");
                            }}
                          >
                            <MessageIcon size={13} />
                            <span>WA</span>
                          </button>
                          {s.status !== "void" && (
                            <button
                              type="button"
                              className="button button-danger-outline"
                              style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem" }}
                              onClick={() => {
                                setVoidTarget(s);
                                setVoidReason("");
                                setVoidConfirmed(false);
                              }}
                              title="Batalkan transaksi dan kembalikan stok"
                            >
                              <TrashIcon size={13} />
                              <span>Void</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* TAB KASIR AKTIF */
        <div>
          {/* SHIFT KASIR BAR */}
          <div
            className="card"
            style={{
              padding: "0.85rem 1rem",
              marginBottom: "1rem",
              display: "flex",
              gap: "0.75rem",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              borderLeft: currentShift
                ? "4px solid var(--green)"
                : "4px solid var(--orange)",
            }}
          >
            {currentShift ? (
              <>
                <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                      Shift Aktif: {currentShift.shift_number}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Dibuka {new Date(currentShift.opened_at).toLocaleString("id-ID")} · Modal awal{" "}
                      {formatIDR(currentShift.opening_cash)}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.9rem", flexWrap: "wrap", fontSize: "0.78rem" }}>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Tunai: </span>
                      <strong>{formatIDR(shiftRecap.cashSales)}</strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Transfer: </span>
                      <strong>{formatIDR(shiftRecap.transferSales)}</strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>QRIS: </span>
                      <strong>{formatIDR(shiftRecap.qrisSales)}</strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Kas kecil: </span>
                      <strong>
                        +{formatIDR(shiftRecap.pettyIn)} / -{formatIDR(shiftRecap.pettyOut)}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Kas sistem: </span>
                      <strong>{formatIDR(shiftRecap.expectedCash)}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => {
                      setPettyType("out");
                      setPettyAmount(0);
                      setPettyNotes("");
                      setShowPettyModal(true);
                    }}
                  >
                    <WalletIcon size={15} />
                    <span>Kas Kecil</span>
                  </button>
                  <button
                    type="button"
                    className="button button-danger-outline"
                    onClick={() => {
                      setClosingCash(0);
                      setClosingNotes("");
                      setShowCloseShiftModal(true);
                    }}
                  >
                    <CheckIcon size={15} />
                    <span>Tutup Shift</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                  <AlertIcon size={18} style={{ color: "var(--warning)" }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                      Shift kasir belum dibuka
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Buka shift dan masukkan modal awal laci kasir sebelum bertransaksi.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => {
                    setOpeningCash(0);
                    setShowOpenShiftModal(true);
                  }}
                >
                  <WalletIcon size={15} />
                  <span>Buka Shift Kasir</span>
                </button>
              </>
            )}
          </div>

          {/* SPLIT SCREEN LAYOUT */}
          <div className="pos-layout">
            {/* KOLOM KIRI: PRODUK & KATALOG */}
            <div>
              <div className="card" style={{ padding: "0.85rem 1rem", marginBottom: "1rem" }}>
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ flex: "1 1 200px", position: "relative" }}>
                    <span
                      style={{
                        position: "absolute",
                        left: "0.75rem",
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <SearchIcon size={16} />
                    </span>
                    <input
                      ref={searchInputRef}
                      type="text"
                      className="input"
                      style={{ paddingLeft: "2.25rem", width: "100%" }}
                      placeholder="Cari nama, SKU, atau scan barcode... (F2)"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                    />
                  </div>

                  <div style={{ minWidth: "150px" }}>
                    <select
                      className="select"
                      value={selectedCat}
                      onChange={(e) => setSelectedCat(e.target.value)}
                      style={{ width: "100%" }}
                    >
                      <option value="semua">Semua Kategori</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div
                  style={{
                    marginTop: "0.6rem",
                    display: "flex",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    alignItems: "center",
                  }}
                >
                  <span>
                    <span className="shortcut-key">F2</span> Cari / Scan
                  </span>
                  <span>
                    <span className="shortcut-key">F9</span> Proses Bayar
                  </span>
                  <span>
                    <span className="shortcut-key">Esc</span> Tutup Modal
                  </span>
                  <span>· Tekan Enter setelah scan barcode untuk menambah produk</span>
                </div>
              </div>

              {loading ? (
                <div className="card" style={{ padding: "3rem", textAlign: "center" }}>
                  <Spinner />
                  <p style={{ marginTop: "0.5rem", color: "var(--text-muted)" }}>
                    Memuat katalog produk kasir...
                  </p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="card">
                  <EmptyState
                    icon={<PackageIcon size={36} />}
                    title="Produk Tidak Ditemukan"
                    description="Coba cari kata kunci lain atau pilih kategori lain."
                  />
                </div>
              ) : (
                <div className="pos-product-grid">
                  {filteredProducts.map((p) => {
                    const isOutOfStock = p.stock <= 0;
                    const inCartItem = cart.find((i) => i.product.id === p.id);
                    const inCartQty = inCartItem?.quantity || 0;
                    const expiry = getExpiryInfo(
                      p.expiry_date,
                      settings.expiryWarningDays,
                    );

                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => addToCart(p)}
                        className={`pos-product-card ${
                          inCartQty > 0 ? "pos-product-card-active" : ""
                        }`}
                      >
                        {inCartQty > 0 && (
                          <span
                            style={{
                              position: "absolute",
                              top: "0.5rem",
                              right: "0.5rem",
                              background: "var(--accent)",
                              color: "#fff",
                              borderRadius: "12px",
                              padding: "0.15rem 0.5rem",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              zIndex: 1,
                            }}
                          >
                            {inCartQty} di keranjang
                          </span>
                        )}

                        <div
                          style={{
                            height: "90px",
                            borderRadius: "6px",
                            overflow: "hidden",
                            background: "var(--bg-subtle)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            marginBottom: "0.25rem",
                          }}
                        >
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <PackageIcon size={24} style={{ color: "var(--text-muted)" }} />
                          )}
                        </div>

                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: "0.88rem",
                            lineHeight: 1.25,
                            minHeight: "2.3rem",
                            color: "var(--text-primary)",
                          }}
                        >
                          {p.name}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "0.3rem",
                          }}
                        >
                          <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                            {p.unit}
                          </span>
                          <span
                            style={{
                              fontSize: "0.72rem",
                              padding: "0.1rem 0.35rem",
                              borderRadius: "4px",
                              background: isOutOfStock
                                ? "rgba(239, 68, 68, 0.1)"
                                : "rgba(34, 197, 94, 0.1)",
                              color: isOutOfStock ? "#ef4444" : "#16a34a",
                              fontWeight: 600,
                            }}
                          >
                            {isOutOfStock ? "Habis" : `Stok: ${p.stock}`}
                          </span>
                        </div>

                        {expiry.status === "expired" || expiry.status === "warning" ? (
                          <span
                            className={`badge ${
                              expiry.status === "expired" ? "badge-danger" : "badge-warning"
                            }`}
                            style={{ alignSelf: "flex-start", fontSize: "0.68rem" }}
                          >
                            {expiry.status === "expired" ? "Kedaluwarsa" : "Hampir ED"} ·{" "}
                            {expiry.label}
                          </span>
                        ) : null}

                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: "0.95rem",
                            color: "var(--accent)",
                            marginTop: "0.2rem",
                          }}
                        >
                          {formatIDR(p.price)}
                        </div>
                        {(p.barcode || p.sku) && (
                          <div style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>
                            {p.barcode || p.sku}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* KOLOM KANAN: KERANJANG KASIR & PEMBAYARAN */}
            <div>
              <div className="card pos-sticky-cart">
                {/* Header Keranjang */}
                <div
                  style={{
                    padding: "1rem",
                    borderBottom: "1px solid var(--border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem" }}>Keranjang Kasir</h3>
                    <small style={{ color: "var(--text-muted)" }}>
                      Kasir: <strong>{currentUser?.name || "Kasir"}</strong>
                    </small>
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                    {cart.length > 0 && (
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ padding: "0.25rem 0.5rem", fontSize: "0.72rem" }}
                        onClick={handleHoldCart}
                        title="Simpan sementara keranjang"
                      >
                        <PauseIcon size={13} />
                        <span>Tahan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="button button-outline"
                      style={{ padding: "0.25rem 0.5rem", fontSize: "0.72rem" }}
                      onClick={() => setShowHeldModal(true)}
                    >
                      <PlayIcon size={13} />
                      <span>Antrean ({heldCarts.length})</span>
                    </button>
                    {cart.length > 0 && (
                      <button
                        type="button"
                        className="button button-outline"
                        style={{
                          padding: "0.25rem 0.5rem",
                          fontSize: "0.72rem",
                          color: "var(--danger)",
                        }}
                        onClick={clearCart}
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                </div>

                {/* Customer Input */}
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    borderBottom: "1px solid var(--border)",
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "0.4rem",
                  }}
                >
                  <input
                    type="text"
                    className="input"
                    style={{ width: "100%", fontSize: "0.82rem" }}
                    placeholder="Nama Pelanggan (Opsional)"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <input
                    type="tel"
                    className="input"
                    style={{ width: "100%", fontSize: "0.82rem" }}
                    placeholder="No. WA Pelanggan (Opsional)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>

                {/* Items List */}
                <div
                  style={{
                    padding: "0.5rem 1rem",
                    maxHeight: "300px",
                    overflowY: "auto",
                  }}
                >
                  {cart.length === 0 ? (
                    <div
                      style={{
                        padding: "2rem 1rem",
                        textAlign: "center",
                        color: "var(--text-muted)",
                      }}
                    >
                      <PackageIcon size={32} style={{ opacity: 0.4, margin: "0 auto 0.5rem" }} />
                      <p style={{ margin: 0, fontSize: "0.85rem" }}>
                        Keranjang kosong. Pilih produk di panel kiri atau scan barcode.
                      </p>
                    </div>
                  ) : (
                    cart.map(({ product, quantity, discountType, discountValue }) => {
                      const gross = product.price * quantity;
                      const itemDiscount = calcDiscountAmount(
                        gross,
                        discountType,
                        discountValue,
                      );
                      const lineTotal = gross - itemDiscount;
                      return (
                        <div
                          key={product.id}
                          style={{
                            padding: "0.6rem 0",
                            borderBottom: "1px dashed var(--border)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "0.6rem",
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: "0.84rem" }}>
                                {product.name}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                {formatIDR(product.price)} / {product.unit}
                              </div>
                            </div>

                            {/* Quantity Controls + Manual Input */}
                            <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                              <button
                                type="button"
                                className="button button-outline"
                                style={{ width: "24px", height: "24px", padding: 0, fontSize: "0.85rem" }}
                                onClick={() => updateQuantity(product.id, quantity - 1)}
                                aria-label="Kurangi jumlah"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                className="input"
                                min={1}
                                max={product.stock}
                                value={quantity}
                                onChange={(e) => {
                                  if (e.target.value === "") return;
                                  updateQuantity(product.id, Number(e.target.value));
                                }}
                                onBlur={(e) => {
                                  if (!e.target.value) {
                                    updateQuantity(product.id, 1);
                                  }
                                }}
                                style={{
                                  width: "48px",
                                  height: "24px",
                                  padding: "0 4px",
                                  textAlign: "center",
                                  fontSize: "0.8rem",
                                  fontWeight: 600,
                                }}
                                aria-label={`Jumlah ${product.name}`}
                              />
                              <button
                                type="button"
                                className="button button-outline"
                                style={{ width: "24px", height: "24px", padding: 0, fontSize: "0.85rem" }}
                                onClick={() => updateQuantity(product.id, quantity + 1)}
                                aria-label="Tambah jumlah"
                              >
                                +
                              </button>
                            </div>

                            <div
                              style={{
                                minWidth: "78px",
                                textAlign: "right",
                                fontWeight: 700,
                                fontSize: "0.82rem",
                              }}
                            >
                              {formatIDR(lineTotal)}
                            </div>

                            <button
                              type="button"
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--text-muted)",
                                cursor: "pointer",
                                padding: "0.2rem",
                              }}
                              onClick={() => removeFromCart(product.id)}
                              aria-label={`Hapus ${product.name}`}
                            >
                              <TrashIcon size={14} />
                            </button>
                          </div>

                          {/* Diskon per item */}
                          <div
                            style={{
                              marginTop: "0.35rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.35rem",
                              flexWrap: "wrap",
                              fontSize: "0.72rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            <TagIcon size={12} />
                            <span>Diskon item:</span>
                            <select
                              className="select"
                              value={discountType}
                              onChange={(e) =>
                                updateItemDiscount(product.id, {
                                  discountType: e.target.value as DiscountType,
                                })
                              }
                              style={{ width: "62px", height: "26px", padding: "0 4px", fontSize: "0.72rem" }}
                            >
                              <option value="nominal">Rp</option>
                              <option value="percent">%</option>
                            </select>
                            <input
                              type="number"
                              className="input"
                              min={0}
                              max={discountType === "percent" ? 100 : gross}
                              value={discountValue || ""}
                              placeholder="0"
                              onChange={(e) =>
                                updateItemDiscount(product.id, {
                                  discountValue: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              style={{ width: "72px", height: "26px", padding: "0 6px", fontSize: "0.72rem" }}
                            />
                            {itemDiscount > 0 && (
                              <span style={{ color: "var(--danger)", fontWeight: 600 }}>
                                -{formatIDR(itemDiscount)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Total & Payment Section */}
                <div
                  style={{
                    padding: "1rem",
                    backgroundColor: "var(--bg-subtle)",
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  {/* Diskon transaksi */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      marginBottom: "0.75rem",
                      fontSize: "0.78rem",
                    }}
                  >
                    <TagIcon size={14} style={{ color: "var(--text-muted)" }} />
                    <span style={{ color: "var(--text-muted)" }}>Diskon Transaksi</span>
                    <select
                      className="select"
                      value={txDiscountType}
                      onChange={(e) => setTxDiscountType(e.target.value as DiscountType)}
                      style={{ width: "66px", height: "30px", padding: "0 4px", fontSize: "0.76rem" }}
                    >
                      <option value="nominal">Rp</option>
                      <option value="percent">%</option>
                    </select>
                    <input
                      type="number"
                      className="input"
                      min={0}
                      value={txDiscountValue || ""}
                      placeholder="0"
                      onChange={(e) =>
                        setTxDiscountValue(Math.max(0, Number(e.target.value) || 0))
                      }
                      style={{ flex: 1, height: "30px", padding: "0 8px", fontSize: "0.78rem" }}
                    />
                  </div>

                  <div style={{ marginBottom: "0.6rem", fontSize: "0.82rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                      <span style={{ color: "var(--text-muted)" }}>Subtotal</span>
                      <span>{formatIDR(totals.subtotal)}</span>
                    </div>
                    {totals.discountTotal > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "0.25rem",
                          color: "var(--danger)",
                        }}
                      >
                        <span>Diskon</span>
                        <span>-{formatIDR(totals.discountTotal)}</span>
                      </div>
                    )}
                    {settings.taxEnabled && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "0.25rem",
                        }}
                      >
                        <span style={{ color: "var(--text-muted)" }}>
                          PPN ({settings.taxPercent}%)
                        </span>
                        <span>{formatIDR(totals.taxAmount)}</span>
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                      paddingTop: "0.5rem",
                      borderTop: "1px dashed var(--border-strong)",
                    }}
                  >
                    <span style={{ fontSize: "0.95rem", fontWeight: 700 }}>Grand Total:</span>
                    <span style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--accent)" }}>
                      {formatIDR(totalAmount)}
                    </span>
                  </div>

                  {/* Metode Pembayaran Selector */}
                  <div style={{ marginBottom: "0.75rem" }}>
                    <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                      Metode Pembayaran
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.4rem" }}>
                      <button
                        type="button"
                        className={`button ${paymentMethod === "tunai" ? "button-primary" : "button-outline"}`}
                        style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                        onClick={() => setPaymentMethod("tunai")}
                      >
                        <WalletIcon size={14} />
                        <span>Tunai</span>
                      </button>
                      <button
                        type="button"
                        className={`button ${paymentMethod === "transfer" ? "button-primary" : "button-outline"}`}
                        style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                        onClick={() => setPaymentMethod("transfer")}
                      >
                        <CreditCardIcon size={14} />
                        <span>Transfer</span>
                      </button>
                      <button
                        type="button"
                        className={`button ${paymentMethod === "qris" ? "button-primary" : "button-outline"}`}
                        style={{ padding: "0.4rem 0.5rem", fontSize: "0.8rem", justifyContent: "center" }}
                        onClick={() => setPaymentMethod("qris")}
                      >
                        <QrCodeIcon size={14} />
                        <span>QRIS</span>
                      </button>
                    </div>
                  </div>

                  {/* FORM TUNAI */}
                  {paymentMethod === "tunai" && (
                    <div style={{ marginBottom: "0.75rem" }}>
                      <label className="form-label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                        Uang Diterima (Rp)
                      </label>
                      <input
                        type="number"
                        className="input"
                        style={{ width: "100%", fontSize: "1rem", fontWeight: 700 }}
                        value={cashGiven || ""}
                        placeholder="0"
                        onChange={(e) => setCashGiven(Number(e.target.value))}
                      />

                      <div style={{ display: "flex", gap: "0.3rem", marginTop: "0.4rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                          onClick={() => setQuickCash(totalAmount)}
                        >
                          Uang Pas
                        </button>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                          onClick={() => setQuickCash(50000)}
                        >
                          50rb
                        </button>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                          onClick={() => setQuickCash(100000)}
                        >
                          100rb
                        </button>
                        <button
                          type="button"
                          className="button button-outline"
                          style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}
                          onClick={() => setQuickCash(200000)}
                        >
                          200rb
                        </button>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: "0.6rem",
                          padding: "0.4rem 0.6rem",
                          backgroundColor:
                            changeAmount >= 0 && cashGiven >= totalAmount ? "#dcfce7" : "#fee2e2",
                          borderRadius: "6px",
                        }}
                      >
                        <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>Kembalian:</span>
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: "0.95rem",
                            color:
                              changeAmount >= 0 && cashGiven >= totalAmount ? "#15803d" : "#b91c1c",
                          }}
                        >
                          {cashGiven < totalAmount
                            ? `Kurang ${formatIDR(totalAmount - cashGiven)}`
                            : formatIDR(changeAmount)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* TRANSFER INFO */}
                  {paymentMethod === "transfer" && (
                    <div
                      style={{
                        padding: "0.6rem",
                        borderRadius: "6px",
                        background: "rgba(37, 99, 235, 0.08)",
                        fontSize: "0.8rem",
                        marginBottom: "0.75rem",
                      }}
                    >
                      {settings.bankName || settings.bankAccount ? (
                        <>
                          <div>
                            {settings.bankName}: <strong>{settings.bankAccount}</strong>
                          </div>
                          <div>
                            a.n. <strong>{settings.bankHolder}</strong>
                          </div>
                        </>
                      ) : (
                        <div>Info rekening belum diatur.</div>
                      )}
                      <small style={{ color: "var(--text-muted)" }}>
                        Pastikan mutasi transfer telah masuk ke m-banking sebelum selesaikan transaksi.{" "}
                        <Link href="/settings" style={{ color: "var(--primary)", fontWeight: 600 }}>
                          Ubah di Pengaturan
                        </Link>
                      </small>
                    </div>
                  )}

                  {/* QRIS INFO */}
                  {paymentMethod === "qris" && (
                    <div
                      style={{
                        padding: "0.75rem",
                        textAlign: "center",
                        borderRadius: "6px",
                        background: "#fff",
                        border: "1px solid var(--border)",
                        marginBottom: "0.75rem",
                      }}
                    >
                      <div
                        style={{
                          width: "140px",
                          height: "140px",
                          margin: "0 auto 0.5rem",
                          backgroundColor: "#f1f5f9",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: "8px",
                          overflow: "hidden",
                        }}
                      >
                        {settings.qrisImageUrl ? (
                          <img
                            src={settings.qrisImageUrl}
                            alt="QRIS Toko"
                            style={{ width: "100%", height: "100%", objectFit: "contain" }}
                          />
                        ) : (
                          <QrCodeIcon size={80} style={{ color: "#1e293b" }} />
                        )}
                      </div>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                        QRIS {settings.companyName.toUpperCase()}
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                        {settings.qrisImageUrl
                          ? "Scan QRIS toko menggunakan aplikasi pembayaran Anda"
                          : "Gambar QRIS belum diatur."}{" "}
                        <Link href="/settings" style={{ color: "var(--primary)", fontWeight: 600 }}>
                          Atur QRIS
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Action Button */}
                  <button
                    type="button"
                    className="button button-primary"
                    style={{ width: "100%", padding: "0.75rem", fontSize: "0.95rem", justifyContent: "center" }}
                    disabled={
                      cart.length === 0 ||
                      submittingSale ||
                      !currentShift ||
                      (paymentMethod === "tunai" && cashGiven < totalAmount)
                    }
                    onClick={handleProcessSale}
                    title="F9 untuk proses bayar"
                  >
                    {submittingSale ? (
                      <>
                        <Spinner /> Memproses...
                      </>
                    ) : (
                      <>
                        <PrinterIcon size={18} /> Selesaikan Transaksi (F9)
                      </>
                    )}
                  </button>
                  {!currentShift && (
                    <p
                      style={{
                        margin: "0.5rem 0 0",
                        fontSize: "0.74rem",
                        color: "var(--warning)",
                        textAlign: "center",
                      }}
                    >
                      Buka shift kasir terlebih dahulu untuk mulai bertransaksi.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUKA SHIFT */}
      <Modal
        open={showOpenShiftModal}
        onClose={() => !openingShift && setShowOpenShiftModal(false)}
        title="Buka Shift Kasir"
        description="Masukkan modal awal laci kasir (opening cash) saat memulai shift."
        size="sm"
      >
        <form onSubmit={handleOpenShift}>
          <div className="form-group">
            <label className="form-label">Modal Awal Laci Kasir (Rp)</label>
            <input
              type="number"
              className="input"
              min={0}
              value={openingCash || ""}
              placeholder="Contoh: 200000"
              onChange={(e) => setOpeningCash(Math.max(0, Number(e.target.value) || 0))}
              autoFocus
            />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button
              type="button"
              className="button button-outline"
              onClick={() => setShowOpenShiftModal(false)}
              disabled={openingShift}
            >
              Batal
            </button>
            <button type="submit" className="button button-primary" disabled={openingShift}>
              {openingShift ? (
                <>
                  <Spinner /> Membuka...
                </>
              ) : (
                <>
                  <WalletIcon size={16} /> Buka Shift
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL TUTUP SHIFT */}
      <Modal
        open={showCloseShiftModal}
        onClose={() => !closingShift && setShowCloseShiftModal(false)}
        title="Rekap & Tutup Shift Kasir"
        description={currentShift ? `Shift ${currentShift.shift_number}` : undefined}
        size="md"
      >
        <form onSubmit={handleCloseShift}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: "0.45rem 1rem",
              fontSize: "0.85rem",
              padding: "0.85rem",
              borderRadius: "8px",
              background: "var(--bg-subtle)",
              marginBottom: "1rem",
            }}
          >
            <span>Modal awal (opening cash)</span>
            <strong>{formatIDR(currentShift?.opening_cash || 0)}</strong>
            <span>Total penjualan Tunai</span>
            <strong>{formatIDR(shiftRecap.cashSales)}</strong>
            <span>Total penjualan Transfer</span>
            <strong>{formatIDR(shiftRecap.transferSales)}</strong>
            <span>Total penjualan QRIS</span>
            <strong>{formatIDR(shiftRecap.qrisSales)}</strong>
            <span>Kas kecil masuk</span>
            <strong>+{formatIDR(shiftRecap.pettyIn)}</strong>
            <span>Kas kecil keluar</span>
            <strong>-{formatIDR(shiftRecap.pettyOut)}</strong>
            <span style={{ fontWeight: 700, paddingTop: "0.35rem", borderTop: "1px dashed var(--border-strong)" }}>
              Uang tunai seharusnya di laci (sistem)
            </span>
            <strong style={{ color: "var(--accent)", paddingTop: "0.35rem", borderTop: "1px dashed var(--border-strong)" }}>
              {formatIDR(shiftRecap.expectedCash)}
            </strong>
          </div>

          <div className="form-group">
            <label className="form-label">Uang Fisik di Laci Saat Tutup Shift (Rp)</label>
            <input
              type="number"
              className="input"
              min={0}
              value={closingCash || ""}
              placeholder="Hitung uang fisik di laci kasir"
              onChange={(e) => setClosingCash(Math.max(0, Number(e.target.value) || 0))}
              autoFocus
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0.6rem 0.75rem",
              borderRadius: "8px",
              marginBottom: "0.75rem",
              background:
                shiftRecap.difference === 0
                  ? "var(--green-soft)"
                  : shiftRecap.difference > 0
                  ? "var(--primary-soft)"
                  : "var(--red-soft)",
              color:
                shiftRecap.difference === 0
                  ? "#15803d"
                  : shiftRecap.difference > 0
                  ? "#0d6cc4"
                  : "#b91c1c",
              fontWeight: 700,
              fontSize: "0.88rem",
            }}
          >
            <span>Selisih uang fisik vs sistem</span>
            <span>{formatIDR(shiftRecap.difference)}</span>
          </div>

          <div className="form-group">
            <label className="form-label">Catatan Shift (Opsional)</label>
            <textarea
              className="input"
              rows={2}
              placeholder="Catatan pergantian shift, kendala, atau info penting..."
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button
              type="button"
              className="button button-outline"
              onClick={() => setShowCloseShiftModal(false)}
              disabled={closingShift}
            >
              Batal
            </button>
            <button type="submit" className="button button-primary" disabled={closingShift}>
              {closingShift ? (
                <>
                  <Spinner /> Menutup...
                </>
              ) : (
                <>
                  <CheckIcon size={16} /> Tutup Shift & Simpan Rekap
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL PETTY CASH */}
      <Modal
        open={showPettyModal}
        onClose={() => !savingPetty && setShowPettyModal(false)}
        title="Kas Kecil (Petty Cash)"
        description="Catat uang kas masuk atau keluar dari laci kasir selama shift berjalan."
        size="sm"
      >
        <form onSubmit={handleAddPettyCash}>
          <div className="form-group">
            <label className="form-label">Jenis Transaksi Kas Kecil</label>
            <select
              className="select"
              value={pettyType}
              onChange={(e) => setPettyType(e.target.value as "in" | "out")}
            >
              <option value="out">Kas Keluar (-) — belanja/operasional toko</option>
              <option value="in">Kas Masuk (+) — setoran/tambahan modal</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Nominal (Rp)</label>
            <input
              type="number"
              className="input"
              min={1}
              value={pettyAmount || ""}
              placeholder="Contoh: 25000"
              onChange={(e) => setPettyAmount(Math.max(0, Number(e.target.value) || 0))}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">Keterangan</label>
            <input
              type="text"
              className="input"
              placeholder="Contoh: Beli es batu / parkir / setoran modal"
              value={pettyNotes}
              onChange={(e) => setPettyNotes(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button
              type="button"
              className="button button-outline"
              onClick={() => setShowPettyModal(false)}
              disabled={savingPetty}
            >
              Batal
            </button>
            <button type="submit" className="button button-primary" disabled={savingPetty}>
              {savingPetty ? (
                <>
                  <Spinner /> Menyimpan...
                </>
              ) : (
                <>
                  <CheckIcon size={16} /> Simpan Kas Kecil
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL ANTREAN DITAHAN */}
      <Modal
        open={showHeldModal}
        onClose={() => setShowHeldModal(false)}
        title="Antrean Transaksi Ditahan"
        description="Panggil kembali keranjang pelanggan yang ditahan sementara."
        size="md"
      >
        {heldCarts.length === 0 ? (
          <EmptyState
            icon={<PauseIcon size={32} />}
            title="Belum Ada Antrean"
            description="Gunakan tombol 'Tahan' pada keranjang untuk menyimpan transaksi pelanggan sementara."
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            {heldCarts.map((held) => {
              const heldTotal = held.items.reduce((sum, item) => {
                const gross = item.price * item.quantity;
                return (
                  sum +
                  gross -
                  calcDiscountAmount(gross, item.discountType, item.discountValue)
                );
              }, 0);
              return (
                <div key={held.id} className="pos-held-chip">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>{held.label}</div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                      {new Date(held.createdAt).toLocaleTimeString("id-ID")} · {held.items.length} item ·{" "}
                      {formatIDR(heldTotal)}
                    </div>
                    <div
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "320px",
                      }}
                    >
                      {held.items.map((item) => `${item.name} x${item.quantity}`).join(", ")}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem", flexShrink: 0 }}>
                    <button
                      type="button"
                      className="button button-primary"
                      style={{ padding: "0.3rem 0.6rem", fontSize: "0.76rem" }}
                      onClick={() => handleRecallHeld(held)}
                    >
                      <PlayIcon size={13} />
                      <span>Panggil</span>
                    </button>
                    <button
                      type="button"
                      className="button button-danger-outline"
                      style={{ padding: "0.3rem 0.5rem", fontSize: "0.76rem" }}
                      onClick={() => handleDeleteHeld(held.id)}
                      aria-label={`Hapus antrean ${held.label}`}
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* MODAL KONFIRMASI VOID */}
      <Modal
        open={!!voidTarget}
        onClose={() => !voiding && setVoidTarget(null)}
        title="Batalkan / Void Transaksi"
        description="Transaksi yang dibatalkan akan mencatat status void dan mengembalikan stok produk."
        size="sm"
      >
        {voidTarget && (
          <form onSubmit={handleVoidSale}>
            <div
              style={{
                padding: "0.75rem",
                borderRadius: "8px",
                background: "var(--red-soft)",
                color: "#b91c1c",
                fontSize: "0.82rem",
                marginBottom: "0.85rem",
              }}
            >
              <div style={{ fontWeight: 700 }}>{voidTarget.sale_number}</div>
              <div>
                {voidTarget.customer_name || "Pelanggan Umum"} ·{" "}
                {formatIDR(voidTarget.total_amount)}
              </div>
              <div style={{ marginTop: "0.3rem" }}>
                Stok produk akan dikembalikan otomatis. Tindakan ini tidak dapat dibatalkan.
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Alasan Pembatalan *</label>
              <textarea
                className="input"
                rows={2}
                required
                placeholder="Contoh: salah input qty / pelanggan batal / transaksi ganda"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                autoFocus
              />
            </div>

            {!isAdmin && (
              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "0.45rem",
                  fontSize: "0.8rem",
                  marginBottom: "0.85rem",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={voidConfirmed}
                  onChange={(e) => setVoidConfirmed(e.target.checked)}
                  style={{ marginTop: "0.15rem" }}
                />
                <span>
                  Saya bukan Admin dan sudah mengonfirmasi pembatalan transaksi ini kepada Admin.
                </span>
              </label>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setVoidTarget(null)}
                disabled={voiding}
              >
                Batal
              </button>
              <button type="submit" className="button button-danger" disabled={voiding}>
                {voiding ? (
                  <>
                    <Spinner /> Memproses...
                  </>
                ) : (
                  <>
                    <TrashIcon size={15} /> Void & Kembalikan Stok
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL STRUK PEMBAYARAN THERMAL */}
      <Modal
        open={showReceiptModal}
        onClose={() => setShowReceiptModal(false)}
        title="Struk Penjualan Kasir"
        size="sm"
      >
        {receiptSale && (
          <div>
            <div ref={receiptRef} id="printable-receipt" className="pos-receipt">
              <div style={{ textAlign: "center", marginBottom: "0.5rem" }}>
                <div style={{ fontWeight: "bold", fontSize: "14px" }}>
                  {settings.companyName.toUpperCase()}
                </div>
                {settings.address && <div>{settings.address}</div>}
                {settings.city && <div>{settings.city}</div>}
                {settings.whatsapp && <div>WA: {settings.whatsapp}</div>}
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div style={{ fontSize: "11px" }}>
                <div>No. Trx : {receiptSale.sale_number}</div>
                <div>Waktu   : {new Date(receiptSale.created_at).toLocaleString("id-ID")}</div>
                <div>Kasir   : {receiptSale.cashier_name}</div>
                <div>Plg     : {receiptSale.customer_name || "Umum"}</div>
                {receiptSale.status === "void" && (
                  <div style={{ fontWeight: "bold" }}>STATUS  : DIBATALKAN / VOID</div>
                )}
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              {/* Items */}
              <div>
                {(receiptSale.items || []).map((item, idx) => {
                  const gross = item.price * item.quantity;
                  const disc = item.discount_amount || 0;
                  return (
                    <div key={item.id || idx} style={{ marginBottom: "0.3rem" }}>
                      <div style={{ fontWeight: 600 }}>{item.product_name}</div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>
                          {item.quantity} x {item.price.toLocaleString("id-ID")}
                        </span>
                        <span>Rp {gross.toLocaleString("id-ID")}</span>
                      </div>
                      {disc > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span>Diskon</span>
                          <span>-Rp {disc.toLocaleString("id-ID")}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              {/* Totals */}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Subtotal:</span>
                <span>Rp {receiptSubtotal.toLocaleString("id-ID")}</span>
              </div>
              {(receiptSale.discount_amount || 0) > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Diskon:</span>
                  <span>-Rp {receiptSale.discount_amount.toLocaleString("id-ID")}</span>
                </div>
              )}
              {((receiptSale.tax_amount || 0) > 0 || settings.taxEnabled) && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>PPN{settings.taxEnabled ? ` (${settings.taxPercent}%)` : ""}:</span>
                  <span>Rp {(receiptSale.tax_amount || 0).toLocaleString("id-ID")}</span>
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: "bold",
                  marginTop: "0.2rem",
                }}
              >
                <span>GRAND TOTAL:</span>
                <span>Rp {receiptSale.total_amount.toLocaleString("id-ID")}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Bayar ({receiptSale.payment_method.toUpperCase()}):</span>
                <span>Rp {receiptSale.amount_paid.toLocaleString("id-ID")}</span>
              </div>

              {receiptSale.payment_method === "tunai" && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Kembali:</span>
                  <span>Rp {receiptSale.change_amount.toLocaleString("id-ID")}</span>
                </div>
              )}

              {receiptSale.payment_method === "transfer" &&
                (settings.bankName || settings.bankAccount) && (
                  <>
                    <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />
                    <div style={{ fontSize: "11px" }}>
                      Transfer: {settings.bankName}
                      <br />
                      No. Rek: {settings.bankAccount}
                      <br />
                      a.n. {settings.bankHolder}
                    </div>
                  </>
                )}

              <div style={{ borderBottom: "1px dashed #000", margin: "0.5rem 0" }} />

              <div
                style={{
                  textAlign: "center",
                  fontSize: "11px",
                  marginTop: "0.5rem",
                  whiteSpace: "pre-line",
                }}
              >
                {settings.receiptFooter}
              </div>
            </div>

            {/* Print, WhatsApp & Close buttons */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "0.6rem",
                marginTop: "1.25rem",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="button button-outline"
                onClick={() => setShowReceiptModal(false)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="button button-outline"
                onClick={handleSendWhatsApp}
              >
                <MessageIcon size={16} />
                <span>Kirim ke WhatsApp</span>
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={handlePrint}
              >
                <PrinterIcon size={16} />
                <span>Cetak Struk</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
