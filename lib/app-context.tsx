"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_SETTINGS,
  SEED_ACTIVITIES,
  SEED_CUSTOMERS,
  SEED_EXPENSES,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_SUPPLIERS,
  SEED_TICKETS,
  SEED_USERS,
} from "./seed";
import type {
  ActivityType,
  Customer,
  CustomerActivity,
  CustomerInput,
  CustomerOrder,
  CustomerPrice,
  ExpenseCategory,
  ExpenseRecord,
  FrozenProduct,
  Order,
  OrderInput,
  OrderLine,
  OrderStatus,
  PosTransactionInput,
  RegisterCustomerInput,
  Session,
  StockActionResult,
  StockIssue,
  StockMovement,
  StoreSettings,
  Supplier,
  SupplierInput,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  User,
  UserInput,
} from "./types";
import { calcPosTotals } from "./pos-utils";
import { formatPhoneDisplay, localDayKey, uid } from "./utils";
import { BUSINESS } from "./business";
import { getCategories, getOrders, getProducts } from "./supabase/service";
import {
  WISHLIST_LOGIN_REQUIRED_MSG,
  addToWishlist,
  clearDemoWishlistStorage,
  getWishlistItems,
  removeFromWishlist,
  type WishlistResult,
} from "./supabase/wishlist";
import { getSupabaseBrowserClient } from "./supabase/client";
import {
  fetchRemoteAccountSnapshot,
  isRemoteAuthAvailable,
  remoteAccountExists,
  signInRemoteAccount,
  signOutRemoteAccount,
  signUpRemoteCustomer,
  type RemoteAccount,
} from "./supabase/auth";
import type {
  CategoryRow,
  OrderWithItems,
  ProductWithInventory,
  WishlistItemWithProduct,
} from "./supabase/database.types";

export interface CartItem {
  productId: string;
  name: string;
  unit: string;
  price: number;
  imageUrl?: string;
  quantity: number;
}

const KEYS = {
  users: "ecco_crm_users_v1",
  customers: "ecco_crm_customers_v1",
  orders: "ecco_crm_orders_v1",
  products: "ecco_crm_products_v1",
  posOrders: "ecco_crm_pos_orders_v1",
  restockLog: "ecco_crm_restock_log_v1",
  expenses: "ecco_crm_expenses_v1",
  suppliers: "ecco_crm_suppliers_v1",
  customerPrices: "ecco_crm_customer_prices_v1",
  session: "ecco_crm_session_v1",
  demoAccountsMerged: "ecco_crm_demo_accounts_merged_v1",
  activities: "ecco_crm_activities_v1",
  tickets: "ecco_crm_tickets_v1",
  cart: "ecco_cart_v1",
  settings: "ecco_settings_v2",
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage penuh atau diblokir: abaikan agar UI tetap berjalan.
  }
}

/**
 * Menambahkan akun demo pelanggan (dan data pelanggan yang terhubung) untuk
 * pengguna yang sudah memiliki data lama di browser sebelum fitur portal ada.
 *
 * Fungsi ini hanya dijalankan SEKALI (dijaga flag `demoAccountsMerged`) supaya
 * akun atau pelanggan yang sengaja dihapus admin tidak muncul lagi saat reload.
 */
function mergeDemoCustomerAccounts(users: User[], customers: Customer[]) {
  const nextUsers = [...users];
  const nextCustomers = [...customers];

  SEED_USERS.filter((user) => user.role === "customer").forEach((seedUser) => {
    if (!nextUsers.some((u) => u.email.toLowerCase() === seedUser.email.toLowerCase())) {
      nextUsers.push(seedUser);
    }
    if (seedUser.customerId && !nextCustomers.some((c) => c.id === seedUser.customerId)) {
      const seedCustomer = SEED_CUSTOMERS.find((c) => c.id === seedUser.customerId);
      if (seedCustomer) nextCustomers.push(seedCustomer);
    }
  });

  return { users: nextUsers, customers: nextCustomers };
}

interface LoginResult {
  ok: boolean;
  error?: string;
  user?: User;
  /** true bila pendaftaran berhasil tetapi perlu verifikasi email dulu. */
  needsEmailVerification?: boolean;
}

/**
 * Gabungkan satu akun remote (Supabase) ke daftar user & customer lokal.
 * ID lokal yang sudah ada dipertahankan agar relasi pesanan tidak rusak,
 * sementara data terbaru dari server dipakai.
 */
function mergeRemoteAccountInto(
  users: User[],
  customers: Customer[],
  account: RemoteAccount,
): { users: User[]; customers: Customer[]; user: User } {
  let nextCustomers = customers;
  let effectiveCustomerId: string | undefined;

  if (account.customer) {
    const remoteCustomer = account.customer;
    const existingCustomer = customers.find(
      (c) =>
        c.id === remoteCustomer.id ||
        (remoteCustomer.email &&
          c.email.toLowerCase() === remoteCustomer.email.toLowerCase()),
    );
    if (existingCustomer) {
      effectiveCustomerId = existingCustomer.id;
      nextCustomers = customers.map((c) =>
        c.id === existingCustomer.id ? { ...c, ...remoteCustomer, id: existingCustomer.id } : c,
      );
    } else {
      effectiveCustomerId = remoteCustomer.id;
      nextCustomers = [...customers, remoteCustomer];
    }
  }

  const remoteUser = account.user;
  const existingUser = users.find(
    (u) =>
      u.id === remoteUser.id ||
      (remoteUser.email && u.email.toLowerCase() === remoteUser.email.toLowerCase()),
  );
  const mergedUser: User = {
    ...remoteUser,
    id: existingUser?.id ?? remoteUser.id,
    password: remoteUser.password || existingUser?.password || "",
    customerId:
      remoteUser.role === "customer"
        ? effectiveCustomerId ?? existingUser?.customerId
        : undefined,
  };
  const nextUsers = existingUser
    ? users.map((u) => (u.id === existingUser.id ? mergedUser : u))
    : [...users, mergedUser];

  return { users: nextUsers, customers: nextCustomers, user: mergedUser };
}

function mergeRemoteUsers(local: User[], remote: User[]): User[] {
  return remote.reduce<User[]>((list, remoteUser) => {
    const existing = list.find(
      (u) =>
        u.id === remoteUser.id ||
        (remoteUser.email && u.email.toLowerCase() === remoteUser.email.toLowerCase()),
    );
    if (!existing) return [...list, remoteUser];
    return list.map((u) =>
      u.id === existing.id
        ? {
            ...u,
            ...remoteUser,
            id: existing.id,
            password: u.password || remoteUser.password,
            customerId: remoteUser.customerId ?? u.customerId,
          }
        : u,
    );
  }, local);
}

function mergeRemoteCustomers(local: Customer[], remote: Customer[]): Customer[] {
  return remote.reduce<Customer[]>((list, remoteCustomer) => {
    const existing = list.find(
      (c) =>
        c.id === remoteCustomer.id ||
        (remoteCustomer.email &&
          c.email.toLowerCase() === remoteCustomer.email.toLowerCase()),
    );
    if (!existing) return [...list, remoteCustomer];
    return list.map((c) =>
      c.id === existing.id ? { ...c, ...remoteCustomer, id: existing.id } : c,
    );
  }, local);
}

/**
 * Menggabungkan permintaan beberapa baris untuk produk yang sama agar
 * pemeriksaan stok tidak bisa diakali lewat baris ganda.
 */
function mergeRequested(items: Array<{ productId: string; qty: number }>) {
  const totals = new Map<string, number>();
  items.forEach((item) => {
    if (!item.productId || !Number.isFinite(item.qty) || item.qty <= 0) return;
    totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.qty);
  });
  return totals;
}

/** Cek ketersediaan stok sebelum transaksi/pesanan disimpan. */
function findStockIssues(
  products: FrozenProduct[],
  requested: Array<{ productId: string; qty: number }>,
): StockIssue[] {
  const totals = mergeRequested(requested);
  const issues: StockIssue[] = [];

  totals.forEach((qty, productId) => {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      issues.push({
        productId,
        productName: "Produk tidak ditemukan",
        unit: "",
        requested: qty,
        available: 0,
      });
      return;
    }
    if (product.stock < qty) {
      issues.push({
        productId,
        productName: product.name,
        unit: product.unit,
        requested: qty,
        available: product.stock,
      });
    }
  });

  return issues;
}

function toStockIssueMessage(issues: StockIssue[]): string {
  if (issues.length === 0) return "";
  return `Stok tidak mencukupi: ${issues
    .map(
      (issue) =>
        `${issue.productName} diminta ${issue.requested} ${issue.unit}, sisa ${issue.available} ${issue.unit}`,
    )
    .join("; ")}.`;
}

/** Baris item pesanan dari input baru maupun pesanan lama. */
export function orderLinesOf(order: Order): OrderLine[] {
  if (order.items && order.items.length > 0) return order.items;
  return [
    {
      productId: "",
      productName: order.product,
      unit: "kg",
      qty: order.quantity,
      price: 0,
    },
  ];
}

/**
 * Baris pesanan lama hanya menyimpan nama produk, bukan id katalog. Fungsi ini
 * mencocokkannya kembali ke katalog agar stok bisa dikembalikan saat pesanan
 * dihapus admin.
 */
function trackableLinesOf(products: FrozenProduct[], order: Order): OrderLine[] {
  return orderLinesOf(order)
    .map((line): OrderLine => {
      if (line.productId) {
        return products.some((product) => product.id === line.productId)
          ? line
          : { ...line, productId: "" };
      }
      const match = products.find(
        (product) => product.name.toLowerCase() === line.productName.trim().toLowerCase(),
      );
      return match ? { ...line, productId: match.id, unit: match.unit } : line;
    })
    .filter((line) => Boolean(line.productId));
}

interface AppContextValue {
  ready: boolean;
  users: User[];
  customers: Customer[];
  orders: Order[];
  products: FrozenProduct[];
  posOrders: CustomerOrder[];
  restockLog: StockMovement[];
  expenses: ExpenseRecord[];
  suppliers: Supplier[];
  customerPrices: CustomerPrice[];
  activities: CustomerActivity[];
  tickets: SupportTicket[];
  currentUser: User | null;
  currentCustomer: Customer | null;
  linkedCustomer: Customer | null;
  settings: StoreSettings;
  updateSettings: (patch: Partial<StoreSettings>) => void;
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  dbProducts: ProductWithInventory[];
  dbCategories: CategoryRow[];
  dbOrders: OrderWithItems[];
  refreshDbProducts: () => Promise<void>;
  refreshDbOrders: () => Promise<void>;
  refreshDbCategories: () => Promise<void>;
  wishlistItems: WishlistItemWithProduct[];
  wishlistLoading: boolean;
  wishlistError: string | null;
  wishlistSessionExpired: boolean;
  wishlistPendingIds: string[];
  refreshWishlist: () => Promise<void>;
  toggleWishlist: (
    productId: string,
  ) => Promise<WishlistResult<{ action: "added" | "removed" }>>;
  removeWishlistItem: (productId: string) => Promise<WishlistResult>;
  isWishlisted: (productId: string) => boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isCustomer: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  registerCustomer: (
    input: Omit<RegisterCustomerInput, "confirmPassword"> & {
      confirmPassword?: string;
      address?: string;
      autoLogin?: boolean;
    },
  ) => Promise<LoginResult>;
  logout: () => void;
  addCustomer: (input: CustomerInput) => Customer;
  updateCustomer: (id: string, input: CustomerInput) => void;
  updateCustomerStatus: (id: string, status: Customer["status"]) => void;
  deleteCustomer: (id: string) => void;
  /** Harga efektif: harga khusus pelanggan bila ada, jika tidak harga normal. */
  resolvePrice: (product: FrozenProduct, customerId?: string | null) => number;
  /** Simpan banyak harga sekaligus. `null` menghapus harga khusus produk tersebut. */
  saveCustomerPrices: (
    customerId: string,
    entries: Record<string, number | null>,
  ) => void;
  addOrder: (customerId: string, input: OrderInput) => StockActionResult<Order>;
  updateOrderStatus: (id: string, status: OrderStatus) => StockActionResult<Order>;
  deleteOrder: (id: string) => void;
  createPosTransaction: (input: PosTransactionInput) => StockActionResult<CustomerOrder>;
  voidPosTransaction: (
    id: string,
    reason?: string,
    voidedBy?: string,
  ) => StockActionResult<CustomerOrder>;
  restockProduct: (
    productId: string,
    quantityAdded: number,
    note?: string,
    unitCost?: number,
  ) => void;
  addExpense: (input: {
    category: ExpenseCategory;
    amount: number;
    description: string;
  }) => ExpenseRecord;
  addProduct: (input: Omit<FrozenProduct, "id">) => FrozenProduct;
  updateProduct: (id: string, updates: Partial<FrozenProduct>) => void;
  addSupplier: (input: SupplierInput) => Supplier;
  updateSupplier: (id: string, updates: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;
  addActivity: (input: {
    customerId: string;
    type: ActivityType;
    title: string;
    description: string;
  }) => void;
  createTicket: (input: {
    subject: string;
    category: TicketCategory;
    message: string;
  }) => SupportTicket | null;
  updateTicketStatus: (id: string, status: TicketStatus, reply?: string) => void;
  addUser: (input: UserInput) => LoginResult;
  deleteUser: (id: string) => LoginResult;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<FrozenProduct[]>([]);
  const [posOrders, setPosOrders] = useState<CustomerOrder[]>([]);
  const [restockLog, setRestockLog] = useState<StockMovement[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [customerPrices, setCustomerPrices] = useState<CustomerPrice[]>([]);
  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [dbProducts, setDbProducts] = useState<ProductWithInventory[]>([]);
  const [dbCategories, setDbCategories] = useState<CategoryRow[]>([]);
  const [dbOrders, setDbOrders] = useState<OrderWithItems[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItemWithProduct[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistError, setWishlistError] = useState<string | null>(null);
  const [wishlistSessionExpired, setWishlistSessionExpired] = useState(false);
  const [wishlistPendingIds, setWishlistPendingIds] = useState<string[]>([]);
  /** Pemilik wishlist yang sedang login; mencegah respons lama menimpa akun baru. */
  const wishlistOwnerRef = useRef<string | null>(null);
  /** Pemilik data wishlist yang sedang ditampilkan (mencegah data akun lama berkedip). */
  const wishlistLoadedOwnerRef = useRef<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    const storedUsers = readJSON<User[] | null>(KEYS.users, null);
    const storedCustomers = readJSON<Customer[] | null>(KEYS.customers, null);
    const storedOrders = readJSON<Order[] | null>(KEYS.orders, null);
    const storedProducts = readJSON<FrozenProduct[] | null>(KEYS.products, null);
    const storedPosOrders = readJSON<CustomerOrder[] | null>(KEYS.posOrders, null);
    const storedRestockLog = readJSON<StockMovement[] | null>(KEYS.restockLog, null);
    const storedExpenses = readJSON<ExpenseRecord[] | null>(KEYS.expenses, null);
    const storedSuppliers = readJSON<Supplier[] | null>(KEYS.suppliers, null);
    const storedCustomerPrices = readJSON<CustomerPrice[] | null>(KEYS.customerPrices, null);
    const storedActivities = readJSON<CustomerActivity[] | null>(KEYS.activities, null);
    const storedTickets = readJSON<SupportTicket[] | null>(KEYS.tickets, null);
    const storedCart = readJSON<CartItem[] | null>(KEYS.cart, null);
    const storedSettings = readJSON<Partial<StoreSettings> | null>(KEYS.settings, null);
    const session = readJSON<Session | null>(KEYS.session, null);
    const demoAccountsMerged = readJSON<boolean>(KEYS.demoAccountsMerged, false);

    const merged = demoAccountsMerged
      ? { users: storedUsers ?? SEED_USERS, customers: storedCustomers ?? SEED_CUSTOMERS }
      : mergeDemoCustomerAccounts(
          storedUsers ?? SEED_USERS,
          storedCustomers ?? SEED_CUSTOMERS,
        );
    if (!demoAccountsMerged) writeJSON(KEYS.demoAccountsMerged, true);

    const nextUsers = merged.users;
    const nextCustomers = merged.customers;
    const nextOrders = storedOrders ?? SEED_ORDERS;
    const nextProducts = storedProducts ?? SEED_PRODUCTS;
    const nextPosOrders = storedPosOrders ?? [];
    const nextRestockLog = storedRestockLog ?? [];
    const nextExpenses = storedExpenses ?? SEED_EXPENSES;
    const nextSuppliers = storedSuppliers ?? SEED_SUPPLIERS;
    const nextCustomerPrices = storedCustomerPrices ?? [];
    const nextActivities = storedActivities ?? SEED_ACTIVITIES;
    const nextTickets = storedTickets ?? SEED_TICKETS;
    const nextCart = storedCart ?? [];
    const nextSettings: StoreSettings = {
      ...DEFAULT_SETTINGS,
      ...(storedSettings ?? {}),
      bankAccounts:
        storedSettings?.bankAccounts && storedSettings.bankAccounts.length > 0
          ? storedSettings.bankAccounts
          : DEFAULT_SETTINGS.bankAccounts,
    };

    if (!storedUsers || nextUsers.length !== storedUsers.length) writeJSON(KEYS.users, nextUsers);
    if (!storedCustomers || nextCustomers.length !== storedCustomers.length) {
      writeJSON(KEYS.customers, nextCustomers);
    }
    if (!storedOrders) writeJSON(KEYS.orders, nextOrders);
    if (!storedProducts) writeJSON(KEYS.products, nextProducts);
    if (!storedPosOrders) writeJSON(KEYS.posOrders, nextPosOrders);
    if (!storedRestockLog) writeJSON(KEYS.restockLog, nextRestockLog);
    if (!storedExpenses) writeJSON(KEYS.expenses, nextExpenses);
    if (!storedSuppliers) writeJSON(KEYS.suppliers, nextSuppliers);
    if (!storedCustomerPrices) writeJSON(KEYS.customerPrices, nextCustomerPrices);
    if (!storedActivities) writeJSON(KEYS.activities, nextActivities);
    if (!storedTickets) writeJSON(KEYS.tickets, nextTickets);
    if (!storedCart) writeJSON(KEYS.cart, nextCart);
    if (!storedSettings) writeJSON(KEYS.settings, nextSettings);

    setUsers(nextUsers);
    setCustomers(nextCustomers);
    setOrders(nextOrders);
    setProducts(nextProducts);
    setPosOrders(nextPosOrders);
    setRestockLog(nextRestockLog);
    setExpenses(nextExpenses);
    setSuppliers(nextSuppliers);
    setCustomerPrices(nextCustomerPrices);
    setActivities(nextActivities);
    setTickets(nextTickets);
    setCart(nextCart);
    setSettings(nextSettings);
    if (session && nextUsers.some((u) => u.id === session.userId)) {
      setCurrentUserId(session.userId);
    }
    setReady(true);
  }, []);

  /**
   * Sinkronisasi akun dari Supabase (bila aktif): memuat akun pelanggan yang
   * terdaftar di perangkat lain & memulihkan sesi Supabase yang masih berlaku.
   * Tanpa Supabase, aplikasi berjalan dengan mode demo localStorage.
   */
  useEffect(() => {
    if (!isRemoteAuthAvailable()) return;
    let cancelled = false;

    (async () => {
      const snapshot = await fetchRemoteAccountSnapshot();
      if (cancelled || !snapshot) return;

      const localUsers = readJSON<User[]>(KEYS.users, []);
      const localCustomers = readJSON<Customer[]>(KEYS.customers, []);
      let nextUsers = mergeRemoteUsers(localUsers, snapshot.users);
      let nextCustomers = mergeRemoteCustomers(localCustomers, snapshot.customers);

      // Sambungkan kembali customerId akun pelanggan ke data pelanggan yang cocok.
      nextUsers = nextUsers.map((user) => {
        if (user.role !== "customer") return user;
        const match =
          nextCustomers.find((customer) => customer.id === user.customerId) ??
          nextCustomers.find(
            (customer) =>
              customer.email &&
              customer.email.toLowerCase() === user.email.toLowerCase(),
          );
        return match && match.id !== user.customerId
          ? { ...user, customerId: match.id }
          : user;
      });

      const localSession = readJSON<Session | null>(KEYS.session, null);
      let restoredUserId: string | null = null;
      if (snapshot.sessionAccount && !localSession) {
        const merged = mergeRemoteAccountInto(
          nextUsers,
          nextCustomers,
          snapshot.sessionAccount,
        );
        nextUsers = merged.users;
        nextCustomers = merged.customers;
        restoredUserId = merged.user.id;
      }

      writeJSON(KEYS.users, nextUsers);
      writeJSON(KEYS.customers, nextCustomers);
      setUsers(nextUsers);
      setCustomers(nextCustomers);

      if (restoredUserId) {
        const session: Session = {
          userId: restoredUserId,
          loginAt: new Date().toISOString(),
        };
        writeJSON(KEYS.session, session);
        setCurrentUserId(restoredUserId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistUsers = useCallback((next: User[]) => {
    setUsers(next);
    writeJSON(KEYS.users, next);
  }, []);

  const persistCustomers = useCallback((next: Customer[]) => {
    setCustomers(next);
    writeJSON(KEYS.customers, next);
  }, []);

  const persistOrders = useCallback((next: Order[]) => {
    setOrders(next);
    writeJSON(KEYS.orders, next);
  }, []);

  const persistProducts = useCallback((next: FrozenProduct[]) => {
    setProducts(next);
    writeJSON(KEYS.products, next);
  }, []);

  const persistPosOrders = useCallback((next: CustomerOrder[]) => {
    setPosOrders(next);
    writeJSON(KEYS.posOrders, next);
  }, []);

  const persistRestockLog = useCallback((next: StockMovement[]) => {
    setRestockLog(next);
    writeJSON(KEYS.restockLog, next);
  }, []);

  const persistExpenses = useCallback((next: ExpenseRecord[]) => {
    setExpenses(next);
    writeJSON(KEYS.expenses, next);
  }, []);

  const persistSuppliers = useCallback((next: Supplier[]) => {
    setSuppliers(next);
    writeJSON(KEYS.suppliers, next);
  }, []);

  const persistCustomerPrices = useCallback((next: CustomerPrice[]) => {
    setCustomerPrices(next);
    writeJSON(KEYS.customerPrices, next);
  }, []);

  const persistActivities = useCallback((next: CustomerActivity[]) => {
    setActivities(next);
    writeJSON(KEYS.activities, next);
  }, []);

  const persistTickets = useCallback((next: SupportTicket[]) => {
    setTickets(next);
    writeJSON(KEYS.tickets, next);
  }, []);

  const persistCart = useCallback((next: CartItem[]) => {
    setCart(next);
    writeJSON(KEYS.cart, next);
  }, []);

  const updateSettings = useCallback((patch: Partial<StoreSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeJSON(KEYS.settings, next);
      return next;
    });
  }, []);

  const refreshDbProducts = useCallback(async () => {
    try {
      setDbProducts(await getProducts(true));
    } catch (e) {
      console.warn("Error refreshing products:", e);
    }
  }, []);

  const refreshDbCategories = useCallback(async () => {
    try {
      setDbCategories(await getCategories());
    } catch (e) {
      console.warn("Error refreshing categories:", e);
    }
  }, []);

  const refreshDbOrders = useCallback(async () => {
    try {
      setDbOrders(await getOrders());
    } catch (e) {
      console.warn("Error refreshing orders:", e);
    }
  }, []);

  useEffect(() => {
    refreshDbProducts();
    refreshDbCategories();
    refreshDbOrders();
  }, [refreshDbProducts, refreshDbCategories, refreshDbOrders]);

  const addToCart = useCallback((item: CartItem) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex((i) => i.productId === item.productId);
      let next: CartItem[];
      if (existingIndex > -1) {
        next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + item.quantity,
        };
      } else {
        next = [...prev, item];
      }
      writeJSON(KEYS.cart, next);
      return next;
    });
  }, []);

  const updateCartQuantity = useCallback((productId: string, quantity: number) => {
    setCart((prev) => {
      let next: CartItem[];
      if (quantity <= 0) {
        next = prev.filter((i) => i.productId !== productId);
      } else {
        next = prev.map((i) => (i.productId === productId ? { ...i, quantity } : i));
      }
      writeJSON(KEYS.cart, next);
      return next;
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => {
      const next = prev.filter((i) => i.productId !== productId);
      writeJSON(KEYS.cart, next);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    persistCart([]);
  }, [persistCart]);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? null,
    [users, currentUserId],
  );
  // Selalu sama dengan pemilik sesi pada render terakhir. Dipakai untuk
  // membuang respons async milik akun sebelumnya (mis. setelah logout/ganti akun).
  wishlistOwnerRef.current = currentUser?.id ?? null;

  const clearWishlistState = useCallback(() => {
    wishlistLoadedOwnerRef.current = null;
    setWishlistItems([]);
    setWishlistError(null);
    setWishlistSessionExpired(false);
    setWishlistPendingIds([]);
    setWishlistLoading(false);
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!currentUser || currentUser.role !== "customer") {
      clearWishlistState();
      return;
    }

    const ownerId = currentUser.id;
    // Jangan pernah menampilkan item milik akun sebelumnya saat berganti akun.
    if (wishlistLoadedOwnerRef.current !== ownerId) {
      wishlistLoadedOwnerRef.current = ownerId;
      setWishlistItems([]);
      setWishlistPendingIds([]);
    }
    setWishlistLoading(true);
    setWishlistError(null);
    setWishlistSessionExpired(false);

    try {
      // Supabase memakai sesi auth; mode demo memakai ID akun lokal yang aktif.
      const res = await getWishlistItems(ownerId);
      if (wishlistOwnerRef.current !== ownerId) return;

      if (res.ok && res.data) {
        wishlistLoadedOwnerRef.current = ownerId;
        setWishlistItems(res.data);
        setWishlistError(null);
        setWishlistSessionExpired(false);
      } else {
        setWishlistItems([]);
        setWishlistSessionExpired(Boolean(res.sessionExpired || res.requiresLogin));
        setWishlistError(res.error ?? "Gagal memuat daftar wishlist.");
      }
    } catch {
      if (wishlistOwnerRef.current !== ownerId) return;
      setWishlistItems([]);
      setWishlistError("Gagal memuat daftar wishlist. Silakan coba lagi.");
    } finally {
      if (wishlistOwnerRef.current === ownerId) setWishlistLoading(false);
    }
  }, [currentUser, clearWishlistState]);

  useEffect(() => {
    if (!ready) return;
    void refreshWishlist();
  }, [ready, currentUser?.id, currentUser?.role, refreshWishlist]);

  useEffect(() => {
    if (!isRemoteAuthAvailable()) return;
    const client = getSupabaseBrowserClient();
    if (!client) return;

    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setWishlistItems([]);
        setWishlistPendingIds([]);
        setWishlistLoading(false);
        setWishlistSessionExpired(true);
      }
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, []);

  const wishlistIdSet = useMemo(
    () => new Set(wishlistItems.map((item) => item.product_id)),
    [wishlistItems],
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIdSet.has(productId),
    [wishlistIdSet],
  );

  const toggleWishlist = useCallback(
    async (
      productId: string,
    ): Promise<WishlistResult<{ action: "added" | "removed" }>> => {
      if (!currentUser || currentUser.role !== "customer") {
        return {
          ok: false,
          requiresLogin: !currentUser,
          error: !currentUser
            ? WISHLIST_LOGIN_REQUIRED_MSG
            : "Fitur Wishlist hanya tersedia untuk akun customer yang sedang login.",
        };
      }

      if (wishlistPendingIds.includes(productId)) {
        return { ok: false, error: "Permintaan sebelumnya masih diproses." };
      }

      const ownerId = currentUser.id;
      const currentlySaved = wishlistIdSet.has(productId);
      setWishlistPendingIds((prev) => [...prev, productId]);

      try {
        if (currentlySaved) {
          const res = await removeFromWishlist(productId, ownerId);
          if (wishlistOwnerRef.current !== ownerId) {
            return { ok: false, error: "Sesi pengguna berubah. Silakan coba lagi." };
          }
          if (!res.ok) {
            if (res.sessionExpired || res.requiresLogin) {
              setWishlistItems([]);
              setWishlistSessionExpired(true);
              setWishlistError(res.error ?? null);
            }
            return {
              ok: false,
              error: res.error,
              requiresLogin: res.requiresLogin,
              sessionExpired: res.sessionExpired,
            };
          }
          setWishlistItems((prev) => prev.filter((item) => item.product_id !== productId));
          return { ok: true, data: { action: "removed" } };
        }

        const res = await addToWishlist(productId, ownerId);
        if (wishlistOwnerRef.current !== ownerId) {
          return { ok: false, error: "Sesi pengguna berubah. Silakan coba lagi." };
        }
        if (!res.ok) {
          if (res.sessionExpired || res.requiresLogin) {
            setWishlistItems([]);
            setWishlistSessionExpired(true);
            setWishlistError(res.error ?? null);
          }
          return {
            ok: false,
            error: res.error,
            requiresLogin: res.requiresLogin,
            sessionExpired: res.sessionExpired,
          };
        }

        if (res.alreadyExists) {
          await refreshWishlist();
          return { ok: true, alreadyExists: true, data: { action: "added" } };
        }

        const matchedProduct = dbProducts.find((p) => p.id === productId) ?? null;
        if (res.data) {
          const row = res.data;
          setWishlistItems((prev) => {
            if (prev.some((item) => item.product_id === row.product_id)) return prev;
            return [{ ...row, product: matchedProduct }, ...prev];
          });
        } else {
          await refreshWishlist();
        }
        return { ok: true, data: { action: "added" } };
      } finally {
        if (wishlistOwnerRef.current === ownerId) {
          setWishlistPendingIds((prev) => prev.filter((id) => id !== productId));
        }
      }
    },
    [currentUser, wishlistPendingIds, wishlistIdSet, dbProducts, refreshWishlist],
  );

  const removeWishlistItem = useCallback(
    async (productId: string): Promise<WishlistResult> => {
      if (!currentUser || currentUser.role !== "customer") {
        return {
          ok: false,
          requiresLogin: !currentUser,
          error: !currentUser
            ? WISHLIST_LOGIN_REQUIRED_MSG
            : "Fitur Wishlist hanya tersedia untuk akun customer yang sedang login.",
        };
      }

      if (wishlistPendingIds.includes(productId)) {
        return { ok: false, error: "Permintaan sebelumnya masih diproses." };
      }

      const ownerId = currentUser.id;
      setWishlistPendingIds((prev) => [...prev, productId]);
      try {
        const res = await removeFromWishlist(productId, ownerId);
        if (wishlistOwnerRef.current !== ownerId) {
          return { ok: false, error: "Sesi pengguna berubah. Silakan coba lagi." };
        }
        if (!res.ok) {
          if (res.sessionExpired || res.requiresLogin) {
            setWishlistItems([]);
            setWishlistSessionExpired(true);
            setWishlistError(res.error ?? null);
          }
          return res;
        }
        setWishlistItems((prev) => prev.filter((item) => item.product_id !== productId));
        return { ok: true };
      } finally {
        if (wishlistOwnerRef.current === ownerId) {
          setWishlistPendingIds((prev) => prev.filter((id) => id !== productId));
        }
      }
    },
    [currentUser, wishlistPendingIds],
  );

  const currentCustomer = useMemo(() => {
    if (!currentUser || currentUser.role !== "customer") return null;
    return customers.find((c) => c.id === currentUser.customerId) ?? null;
  }, [customers, currentUser]);

  const linkedCustomer = useMemo(() => {
    if (!currentUser || currentUser.role !== "customer") return null;
    if (currentCustomer) return currentCustomer;
    return (
      customers.find(
        (c) => c.email.toLowerCase() === currentUser.email.toLowerCase(),
      ) ?? null
    );
  }, [currentCustomer, currentUser, customers]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const normalized = email.trim().toLowerCase();

      // 1) Coba Supabase Auth lebih dulu agar akun yang dibuat di perangkat
      //    lain tetap bisa masuk (tersimpan di server, bukan localStorage).
      let remoteError = "";
      if (isRemoteAuthAvailable()) {
        const remote = await signInRemoteAccount(normalized, password);
        if (remote.ok && remote.user) {
          const merged = mergeRemoteAccountInto(users, customers, {
            user: remote.user,
            customer: remote.customer,
          });
          persistUsers(merged.users);
          persistCustomers(merged.customers);
          const session: Session = {
            userId: merged.user.id,
            loginAt: new Date().toISOString(),
          };
          writeJSON(KEYS.session, session);
          setCurrentUserId(merged.user.id);
          return { ok: true, user: merged.user };
        }
        remoteError = remote.error ?? "";
      }

      // 2) Fallback akun lokal (localStorage), mendukung hash `scrypt$` maupun akun bawaan.
      const found = users.find(
        (u) => u.email.toLowerCase() === normalized && u.password !== "",
      );
      if (!found) {
        return {
          ok: false,
          error:
            remoteError && !remoteError.includes("Email atau kata sandi")
              ? remoteError
              : "Email atau kata sandi tidak sesuai.",
        };
      }

      if (found.password.startsWith("scrypt$")) {
        try {
          const response = await fetch("/api/auth/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password, storedHash: found.password }),
          });
          const data = (await response.json()) as { valid?: boolean };
          if (!response.ok || !data.valid) {
            return { ok: false, error: "Email atau kata sandi tidak sesuai." };
          }
        } catch {
          return { ok: false, error: "Gagal memverifikasi kata sandi. Silakan coba lagi." };
        }
      } else if (found.password !== password) {
        return { ok: false, error: "Email atau kata sandi tidak sesuai." };
      }

      const session: Session = { userId: found.id, loginAt: new Date().toISOString() };
      writeJSON(KEYS.session, session);
      setCurrentUserId(found.id);
      return { ok: true, user: found };
    },
    [users, customers, persistUsers, persistCustomers],
  );

  const registerCustomer = useCallback(
    async (
      input: Omit<RegisterCustomerInput, "confirmPassword"> & {
        confirmPassword?: string;
        address?: string;
        autoLogin?: boolean;
      },
    ): Promise<LoginResult> => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return {
          ok: false,
          error: "Email sudah terdaftar. Silakan gunakan email lain atau masuk.",
        };
      }

      // 1) Bila Supabase aktif, daftarkan akun ke Supabase Auth + simpan profil
      //    pelanggan di database agar bisa login dari perangkat mana pun.
      if (isRemoteAuthAvailable()) {
        if (await remoteAccountExists(email)) {
          return {
            ok: false,
            error: "Email sudah terdaftar. Silakan gunakan email lain atau masuk.",
          };
        }
        const remote = await signUpRemoteCustomer({
          name: input.name,
          email,
          password: input.password,
          phone: input.phone,
          address: input.address,
        });
        if (!remote.ok) {
          return {
            ok: false,
            error: remote.error || "Gagal mendaftar.",
            needsEmailVerification: remote.needsEmailVerification,
          };
        }
        if (!remote.user || !remote.customer) {
          return { ok: false, error: "Pendaftaran gagal: data akun tidak lengkap." };
        }
        const merged = mergeRemoteAccountInto(users, customers, {
          user: remote.user,
          customer: remote.customer,
        });
        persistUsers(merged.users);
        persistCustomers(merged.customers);

        if (input.autoLogin === false) {
          await signOutRemoteAccount();
          return { ok: true, user: merged.user };
        }

        const session: Session = {
          userId: merged.user.id,
          loginAt: new Date().toISOString(),
        };
        writeJSON(KEYS.session, session);
        setCurrentUserId(merged.user.id);
        return { ok: true, user: merged.user };
      }

      // 2) Mode lokal tanpa Supabase: validasi & hash kata sandi via /api/auth/register.
      try {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: input.name,
            email,
            phone: input.phone,
            password: input.password,
            confirmPassword: input.confirmPassword ?? input.password,
            existingEmails: users.map((u) => u.email),
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
          data?: {
            name: string;
            email: string;
            phone: string;
            passwordHash: string;
          };
        };

        if (!response.ok || !payload.ok || !payload.data) {
          return { ok: false, error: payload.error ?? "Gagal mendaftar." };
        }

        const stamp = new Date().toISOString();
        const customer: Customer = {
          id: uid("cst"),
          name: payload.data.name,
          company: `Pelanggan ${BUSINESS.brandName}`,
          email: payload.data.email,
          phone: formatPhoneDisplay(payload.data.phone),
          city: "Kota Semarang",
          address: input.address?.trim() || undefined,
          segment: "retail",
          status: "aktif",
          value: 0,
          notes: "Terdaftar melalui form pendaftaran pelanggan.",
          createdAt: stamp,
          updatedAt: stamp,
        };
        const newUser: User = {
          id: uid("usr_cust"),
          name: customer.name,
          email: payload.data.email,
          password: payload.data.passwordHash,
          role: "customer",
          title: `Pelanggan ${BUSINESS.brandName}`,
          phone: customer.phone,
          customerId: customer.id,
          createdAt: stamp,
        };
        persistCustomers([customer, ...customers]);
        persistUsers([...users, newUser]);

        if (input.autoLogin !== false) {
          const session: Session = { userId: newUser.id, loginAt: stamp };
          writeJSON(KEYS.session, session);
          setCurrentUserId(newUser.id);
        }
        return { ok: true, user: newUser };
      } catch {
        return { ok: false, error: "Terjadi gangguan jaringan saat mendaftar. Silakan coba lagi." };
      }
    },
    [users, customers, persistCustomers, persistUsers],
  );

  const logout = useCallback(() => {
    // Hapus sesi Supabase (bila aktif) agar tidak dipulihkan saat aplikasi dibuka lagi.
    void signOutRemoteAccount();
    window.localStorage.removeItem(KEYS.session);
    wishlistOwnerRef.current = null;
    clearWishlistState();
    setCurrentUserId(null);
  }, [clearWishlistState]);

  const addCustomer = useCallback(
    (input: CustomerInput) => {
      const stamp = new Date().toISOString();
      const customer: Customer = {
        ...input,
        id: uid("cst"),
        createdAt: stamp,
        updatedAt: stamp,
      };
      persistCustomers([customer, ...customers]);
      return customer;
    },
    [customers, persistCustomers],
  );

  const updateCustomer = useCallback(
    (id: string, input: CustomerInput) => {
      persistCustomers(
        customers.map((c) =>
          c.id === id ? { ...c, ...input, updatedAt: new Date().toISOString() } : c,
        ),
      );
    },
    [customers, persistCustomers],
  );

  const updateCustomerStatus = useCallback(
    (id: string, status: Customer["status"]) => {
      persistCustomers(
        customers.map((c) =>
          c.id === id ? { ...c, status, updatedAt: new Date().toISOString() } : c,
        ),
      );
    },
    [customers, persistCustomers],
  );

  const deleteCustomer = useCallback(
    (id: string) => {
      persistCustomers(customers.filter((c) => c.id !== id));
      persistOrders(orders.filter((o) => o.customerId !== id));
      // Harga khusus milik pelanggan ini ikut dihapus.
      persistCustomerPrices(customerPrices.filter((p) => p.customerId !== id));
      // Akun portal yang terhubung ke pelanggan ini ikut dihapus.
      const linked = users.filter((u) => u.customerId === id);
      if (linked.length > 0) {
        persistUsers(users.filter((u) => u.customerId !== id));
      }
    },
    [
      customers,
      orders,
      users,
      customerPrices,
      persistCustomers,
      persistOrders,
      persistCustomerPrices,
      persistUsers,
    ],
  );

  const resolvePrice = useCallback(
    (product: FrozenProduct, customerId?: string | null) => {
      if (!customerId) return product.price;
      const override = customerPrices.find(
        (entry) => entry.customerId === customerId && entry.productId === product.id,
      );
      return override ? override.price : product.price;
    },
    [customerPrices],
  );

  const saveCustomerPrices = useCallback(
    (customerId: string, entries: Record<string, number | null>) => {
      const stamp = new Date().toISOString();
      const next = customerPrices.filter((entry) => entry.customerId !== customerId);
      const added: CustomerPrice[] = [];

      Object.entries(entries).forEach(([productId, value]) => {
        if (value === null || !Number.isFinite(value) || value <= 0) return;
        const existing = customerPrices.find(
          (entry) => entry.customerId === customerId && entry.productId === productId,
        );
        added.push({
          id: existing?.id ?? uid("cpr"),
          customerId,
          productId,
          price: Math.round(value),
          updatedAt: stamp,
        });
      });

      persistCustomerPrices([...next, ...added]);
    },
    [customerPrices, persistCustomerPrices],
  );

  const addOrder = useCallback(
    (customerId: string, input: OrderInput): StockActionResult<Order> => {
      const lines: OrderLine[] =
        input.items && input.items.length > 0
          ? input.items
          : [
              {
                productId: "",
                productName: input.product,
                unit: "kg",
                qty: input.quantity,
                price: 0,
              },
            ];

      const issues = findStockIssues(
        products,
        lines.map((line) => ({ productId: line.productId, qty: line.qty })),
      );
      if (issues.length > 0) {
        return { ok: false, error: toStockIssueMessage(issues), issues };
      }

      const stamp = new Date().toISOString();
      const totalAmount = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
      const first = lines[0];
      // Stok hanya bisa dipotong jika baris pesanan terhubung ke produk katalog.
      const trackable = lines.filter((line) => line.productId);
      const order: Order = {
        id: uid("ord"),
        customerId,
        product: first.productName,
        quantity: first.qty,
        notes: input.notes,
        status: "baru",
        createdAt: stamp,
        updatedAt: stamp,
        items: lines,
        totalAmount,
        stockStatus: trackable.length > 0 ? "dipotong" : undefined,
      };

      // Potong stok langsung saat pesanan dibuat, seperti transaksi kasir.
      const requested = mergeRequested(
        trackable.map((line) => ({ productId: line.productId, qty: line.qty })),
      );
      persistProducts(
        products.map((product) => {
          const qty = requested.get(product.id);
          if (!qty) return product;
          return { ...product, stock: Math.max(0, product.stock - qty) };
        }),
      );

      const movements: StockMovement[] = trackable.map((line) => {
        const product = products.find((item) => item.id === line.productId);
        return {
          id: uid("out"),
          productId: line.productId,
          productName: product?.name ?? line.productName,
          sku: product?.sku ?? "",
          quantity: line.qty,
          type: "keluar" as const,
          note: `Pesanan mitra ${order.id.toUpperCase()}`,
          createdAt: stamp,
          createdBy: currentUser?.name ?? "Pelanggan",
        };
      });
      if (movements.length > 0) persistRestockLog([...movements, ...restockLog]);

      persistOrders([order, ...orders]);
      return { ok: true, data: order };
    },
    [
      orders,
      products,
      restockLog,
      currentUser,
      persistOrders,
      persistProducts,
      persistRestockLog,
    ],
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderStatus): StockActionResult<Order> => {
      const target = orders.find((order) => order.id === id);
      if (!target) return { ok: false, error: "Pesanan tidak ditemukan." };

      const updated: Order = {
        ...target,
        status,
        updatedAt: new Date().toISOString(),
      };
      persistOrders(orders.map((order) => (order.id === id ? updated : order)));
      return { ok: true, data: updated };
    },
    [orders, persistOrders],
  );

  const deleteOrder = useCallback(
    (id: string) => {
      const target = orders.find((order) => order.id === id);

      // Kembalikan stok yang sempat dipotong agar stok freezer tetap akurat.
      if (target && target.stockStatus === "dipotong") {
        const lines = trackableLinesOf(products, target);
        const requested = mergeRequested(
          lines.map((line) => ({ productId: line.productId, qty: line.qty })),
        );
        if (requested.size > 0) {
          persistProducts(
            products.map((product) => {
              const qty = requested.get(product.id);
              if (!qty) return product;
              return { ...product, stock: product.stock + qty };
            }),
          );
          const movements: StockMovement[] = lines.map((line) => {
            const product = products.find((item) => item.id === line.productId);
            return {
              id: uid("in"),
              productId: line.productId,
              productName: product?.name ?? line.productName,
              sku: product?.sku ?? "",
              quantity: line.qty,
              type: "masuk" as const,
              note: `Pengembalian stok pesanan ${target.id.toUpperCase()} (dihapus)`,
              createdAt: new Date().toISOString(),
              createdBy: currentUser?.name ?? "Admin",
            };
          });
          persistRestockLog([...movements, ...restockLog]);
        }
      }

      persistOrders(orders.filter((order) => order.id !== id));
    },
    [
      orders,
      products,
      restockLog,
      currentUser,
      persistOrders,
      persistProducts,
      persistRestockLog,
    ],
  );

  const createPosTransaction = useCallback(
    (input: PosTransactionInput): StockActionResult<CustomerOrder> => {
      const stamp = new Date().toISOString();
      const items = input.items.filter((item) => item.qty > 0);

      const issues = findStockIssues(
        products,
        items.map((item) => ({ productId: item.productId, qty: item.qty })),
      );
      if (issues.length > 0) {
        return { ok: false, error: toStockIssueMessage(issues), issues };
      }

      const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
      const totals = calcPosTotals(
        subtotal,
        input.discountType,
        input.discountValue,
        input.taxEnabled,
        input.taxPercent,
      );
      const totalAmount = totals.totalAmount;
      const customer = input.customerId
        ? customers.find((c) => c.id === input.customerId)
        : undefined;

      const dayKey = localDayKey(new Date(stamp));
      const sequence =
        posOrders.filter((order) => localDayKey(new Date(order.createdAt)) === dayKey).length + 1;
      const orderNumber = `INV-${dayKey.replace(/-/g, "")}-${String(sequence).padStart(3, "0")}`;

      const order: CustomerOrder = {
        id: uid("pos"),
        orderNumber,
        customerId: customer?.id ?? "walk-in",
        customerName:
          input.customerName?.trim() || customer?.name || "Pelanggan Umum (Walk-in)",
        company: customer?.company ?? "Walk-in",
        items,
        totalAmount,
        status: "selesai",
        deliveryDate: stamp,
        deliveryAddress: customer?.city
          ? `Ambil di toko · ${customer.city}`
          : "Ambil di toko (walk-in)",
        notes: "",
        coldChainTemp: "-18 °C",
        createdAt: stamp,
        updatedAt: stamp,
        paymentMethod: input.paymentMethod,
        cashPaid: input.paymentMethod === "tunai" ? input.cashPaid ?? totalAmount : totalAmount,
        change:
          input.paymentMethod === "tunai"
            ? input.change ?? Math.max(0, (input.cashPaid ?? totalAmount) - totalAmount)
            : 0,
        cashierName: currentUser?.name ?? "Kasir",
        subtotal: totals.subtotal,
        discountType: input.discountType,
        discountValue: input.discountValue,
        discountAmount: totals.discountAmount,
        taxEnabled: Boolean(input.taxEnabled),
        taxPercent: Number(input.taxPercent) || 0,
        taxAmount: totals.taxAmount,
      };

      const sold = mergeRequested(
        items.map((item) => ({ productId: item.productId, qty: item.qty })),
      );
      persistProducts(
        products.map((product) => {
          const qty = sold.get(product.id);
          if (!qty) return product;
          return { ...product, stock: Math.max(0, product.stock - qty) };
        }),
      );

      const movements: StockMovement[] = items.map((item) => {
        const product = products.find((p) => p.id === item.productId);
        return {
          id: uid("out"),
          productId: item.productId,
          productName: product?.name ?? item.productName,
          sku: product?.sku ?? "",
          quantity: item.qty,
          type: "keluar" as const,
          note: `Penjualan kasir ${orderNumber}`,
          createdAt: stamp,
          createdBy: currentUser?.name ?? "Kasir",
        };
      });
      if (movements.length > 0) persistRestockLog([...movements, ...restockLog]);

      persistPosOrders([order, ...posOrders]);
      return { ok: true, data: order };
    },
    [
      products,
      posOrders,
      customers,
      currentUser,
      persistProducts,
      persistPosOrders,
      persistRestockLog,
      restockLog,
    ],
  );

  const voidPosTransaction = useCallback(
    (id: string, reason?: string, voidedBy?: string): StockActionResult<CustomerOrder> => {
      const target = posOrders.find((order) => order.id === id);
      if (!target) return { ok: false, error: "Transaksi tidak ditemukan." };
      if (target.status === "dibatalkan") {
        return { ok: false, error: "Transaksi ini sudah dibatalkan (VOID)." };
      }

      const stamp = new Date().toISOString();
      const restored = mergeRequested(
        target.items.map((item) => ({ productId: item.productId, qty: item.qty })),
      );
      if (restored.size > 0) {
        persistProducts(
          products.map((product) => {
            const qty = restored.get(product.id);
            if (!qty) return product;
            return { ...product, stock: product.stock + qty };
          }),
        );
        const movements: StockMovement[] = target.items.map((item) => {
          const product = products.find((p) => p.id === item.productId);
          return {
            id: uid("in"),
            productId: item.productId,
            productName: product?.name ?? item.productName,
            sku: product?.sku ?? "",
            quantity: item.qty,
            type: "masuk" as const,
            note: `Pengembalian stok transaksi ${target.orderNumber} (void)`,
            createdAt: stamp,
            createdBy: voidedBy ?? currentUser?.name ?? "Kasir",
          };
        });
        persistRestockLog([...movements, ...restockLog]);
      }

      const updated: CustomerOrder = {
        ...target,
        status: "dibatalkan",
        voidReason: reason?.trim() || "Dibatalkan oleh kasir",
        voidedAt: stamp,
        voidedBy: voidedBy ?? currentUser?.name ?? "Kasir",
        updatedAt: stamp,
      };
      persistPosOrders(posOrders.map((order) => (order.id === id ? updated : order)));
      return { ok: true, data: updated };
    },
    [
      posOrders,
      products,
      restockLog,
      currentUser,
      persistProducts,
      persistPosOrders,
      persistRestockLog,
    ],
  );

  const restockProduct = useCallback(
    (productId: string, quantityAdded: number, note?: string, unitCost?: number) => {
      const quantity = Math.floor(quantityAdded);
      if (!Number.isFinite(quantity) || quantity <= 0) return;

      const target = products.find((product) => product.id === productId);
      if (!target) return;

      persistProducts(
        products.map((product) =>
          product.id === productId
            ? { ...product, stock: product.stock + quantity }
            : product,
        ),
      );

      const movement: StockMovement = {
        id: uid("rst"),
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        quantity,
        type: "masuk",
        note: note?.trim() ?? "",
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.name ?? "Staf",
        unitCost:
          unitCost && Number.isFinite(unitCost) && unitCost > 0
            ? Math.round(unitCost)
            : undefined,
      };
      persistRestockLog([movement, ...restockLog]);
    },
    [products, restockLog, currentUser, persistProducts, persistRestockLog],
  );

  const addExpense = useCallback(
    (input: { category: ExpenseCategory; amount: number; description: string }): ExpenseRecord => {
      const expense: ExpenseRecord = {
        id: uid("exp"),
        category: input.category,
        amount: Math.max(0, Math.round(input.amount)),
        description: input.description.trim(),
        date: new Date().toISOString(),
        createdBy: currentUser?.name ?? "Admin",
      };
      persistExpenses([expense, ...expenses]);
      return expense;
    },
    [expenses, currentUser, persistExpenses],
  );

  const addProduct = useCallback(
    (input: Omit<FrozenProduct, "id">): FrozenProduct => {
      const product: FrozenProduct = { ...input, id: uid("prd") };
      persistProducts([product, ...products]);
      return product;
    },
    [products, persistProducts],
  );

  const updateProduct = useCallback(
    (id: string, updates: Partial<FrozenProduct>) => {
      persistProducts(
        products.map((product) =>
          product.id === id ? { ...product, ...updates, id: product.id } : product,
        ),
      );
    },
    [products, persistProducts],
  );

  const addSupplier = useCallback(
    (input: SupplierInput): Supplier => {
      const supplier: Supplier = {
        ...input,
        id: uid("sup"),
        createdAt: new Date().toISOString(),
      };
      persistSuppliers([supplier, ...suppliers]);
      return supplier;
    },
    [suppliers, persistSuppliers],
  );

  const updateSupplier = useCallback(
    (id: string, updates: Partial<Supplier>) => {
      persistSuppliers(
        suppliers.map((supplier) =>
          supplier.id === id ? { ...supplier, ...updates, id: supplier.id } : supplier,
        ),
      );
    },
    [suppliers, persistSuppliers],
  );

  const deleteSupplier = useCallback(
    (id: string) => {
      persistSuppliers(suppliers.filter((supplier) => supplier.id !== id));
    },
    [suppliers, persistSuppliers],
  );

  const addActivity = useCallback(
    (input: {
      customerId: string;
      type: ActivityType;
      title: string;
      description: string;
    }) => {
      const activity: CustomerActivity = {
        id: uid("act"),
        customerId: input.customerId,
        type: input.type,
        title: input.title.trim(),
        description: input.description.trim(),
        authorName: currentUser?.name ?? `Tim ${BUSINESS.brandName}`,
        createdAt: new Date().toISOString(),
      };
      persistActivities([activity, ...activities]);
    },
    [activities, currentUser, persistActivities],
  );

  const createTicket = useCallback(
    (input: {
      subject: string;
      category: TicketCategory;
      message: string;
    }): SupportTicket | null => {
      if (!linkedCustomer) return null;
      const stamp = new Date().toISOString();
      const ticket: SupportTicket = {
        id: uid("tkt"),
        customerId: linkedCustomer.id,
        customerName: linkedCustomer.name,
        company: linkedCustomer.company,
        subject: input.subject.trim(),
        category: input.category,
        status: "terbuka",
        message: input.message.trim(),
        createdAt: stamp,
        updatedAt: stamp,
      };
      persistTickets([ticket, ...tickets]);
      return ticket;
    },
    [linkedCustomer, tickets, persistTickets],
  );

  const updateTicketStatus = useCallback(
    (id: string, status: TicketStatus, reply?: string) => {
      const stamp = new Date().toISOString();
      persistTickets(
        tickets.map((t) =>
          t.id === id
            ? {
                ...t,
                status,
                reply: reply !== undefined ? reply.trim() : t.reply,
                updatedAt: stamp,
              }
            : t,
        ),
      );
    },
    [tickets, persistTickets],
  );

  const addUser = useCallback(
    (input: UserInput): LoginResult => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, error: "Email sudah digunakan oleh pengguna lain." };
      }
      if (input.role === "customer" && !input.customerId) {
        return { ok: false, error: "Pilih data pelanggan untuk akun portal." };
      }
      const user: User = {
        ...input,
        email,
        id: uid("usr"),
        customerId: input.role === "customer" ? input.customerId : undefined,
        createdAt: new Date().toISOString(),
      };
      persistUsers([...users, user]);
      return { ok: true };
    },
    [users, persistUsers],
  );

  const deleteUser = useCallback(
    (id: string): LoginResult => {
      if (id === currentUserId) {
        return { ok: false, error: "Anda tidak dapat menghapus akun yang sedang digunakan." };
      }
      persistUsers(users.filter((u) => u.id !== id));
      return { ok: true };
    },
    [users, currentUserId, persistUsers],
  );

  const resetDemoData = useCallback(() => {
    persistUsers(SEED_USERS);
    persistCustomers(SEED_CUSTOMERS);
    persistOrders(SEED_ORDERS);
    persistProducts(SEED_PRODUCTS);
    persistPosOrders([]);
    persistRestockLog([]);
    persistExpenses(SEED_EXPENSES);
    persistSuppliers(SEED_SUPPLIERS);
    persistCustomerPrices([]);
    persistActivities(SEED_ACTIVITIES);
    persistTickets(SEED_TICKETS);
    persistCart([]);
    clearDemoWishlistStorage();
    wishlistOwnerRef.current = null;
    clearWishlistState();
    setSettings(DEFAULT_SETTINGS);
    writeJSON(KEYS.settings, DEFAULT_SETTINGS);
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
  }, [
    clearWishlistState,
    persistUsers,
    persistCustomers,
    persistOrders,
    persistProducts,
    persistPosOrders,
    persistRestockLog,
    persistExpenses,
    persistSuppliers,
    persistCustomerPrices,
    persistActivities,
    persistTickets,
    persistCart,
  ]);

  const value: AppContextValue = {
    ready,
    users,
    customers,
    orders,
    products,
    posOrders,
    restockLog,
    expenses,
    suppliers,
    customerPrices,
    activities,
    tickets,
    currentUser,
    currentCustomer,
    linkedCustomer,
    settings,
    updateSettings,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    dbProducts,
    dbCategories,
    dbOrders,
    refreshDbProducts,
    refreshDbOrders,
    refreshDbCategories,
    wishlistItems,
    wishlistLoading,
    wishlistError,
    wishlistSessionExpired,
    wishlistPendingIds,
    refreshWishlist,
    toggleWishlist,
    removeWishlistItem,
    isWishlisted,
    isAdmin: currentUser?.role === "admin",
    isStaff: currentUser?.role === "staff",
    isCustomer: currentUser?.role === "customer",
    login,
    registerCustomer,
    logout,
    addCustomer,
    updateCustomer,
    updateCustomerStatus,
    deleteCustomer,
    resolvePrice,
    saveCustomerPrices,
    addOrder,
    updateOrderStatus,
    deleteOrder,
    createPosTransaction,
    voidPosTransaction,
    restockProduct,
    addExpense,
    addProduct,
    updateProduct,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    addActivity,
    createTicket,
    updateTicketStatus,
    addUser,
    deleteUser,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppProvider");
  return ctx;
}
