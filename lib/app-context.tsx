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
  SEED_ACTIVITIES,
  SEED_CUSTOMERS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_TICKETS,
  SEED_USERS,
} from "./seed";
import type {
  ActivityType,
  AppSettings,
  AuditAction,
  AuditLogEntry,
  Customer,
  CustomerActivity,
  CustomerInput,
  CustomerOrder,
  CustomerStatus,
  FrozenProduct,
  OrderItem,
  OrderStatus,
  Session,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  User,
  UserInput,
} from "./types";
import { uid } from "./utils";
import { BUSINESS } from "./business";
import { CATEGORY_LABEL } from "./types";
import {
  buildSessionExpiry,
  checkPasswordStrength,
  createRecoveryCode,
  createSalt,
  hashPassword,
  verifyPassword,
} from "./auth";

import {
  getCategories,
  getOrders,
  getProducts,
} from "./supabase/service";
import type {
  CategoryRow,
  OrderWithItems,
  ProductWithInventory,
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
  activities: "ecco_crm_activities_v1",
  tickets: "ecco_crm_tickets_v1",
  session: "ecco_crm_session_v1",
  cart: "ecco_cart_v1",
  settings: "ecco_crm_settings_v2",
  audit: "ecco_crm_audit_v1",
};

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: BUSINESS.brandName,
  address: BUSINESS.addressLine,
  city: BUSINESS.city,
  phone: BUSINESS.phone,
  whatsapp: BUSINESS.whatsapp,
  website: "https://eccofrozen.vercel.app",
  taxEnabled: true,
  taxPercent: 11,
  receiptFooter:
    "Terima kasih telah berbelanja di Ecco Frozen Food. Simpan produk dalam freezer (-18°C) dan simpan struk ini sebagai bukti pembayaran.",
  bankName: BUSINESS.bank.name,
  bankAccount: BUSINESS.bank.account,
  bankHolder: BUSINESS.bank.holder,
  updatedAt: new Date().toISOString(),
};

const BACKUP_VERSION = 1;
const AUDIT_LIMIT = 250;

interface ResetRequest {
  email: string;
  code: string;
  expiresAt: string;
}

interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  data: Record<string, unknown>;
}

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

/** Migrasi kata sandi teks polos lama menjadi hash + salt. */
function migrateUsers(list: User[]): User[] {
  return list.map((user) => {
    const next: User = { ...user };
    delete next.password;
    if (!next.passwordHash || !next.passwordSalt) {
      const salt = next.passwordSalt || createSalt();
      next.passwordSalt = salt;
      next.passwordHash = hashPassword(user.password || "EccoDemo123", salt);
      next.passwordUpdatedAt = next.passwordUpdatedAt || new Date().toISOString();
    }
    return next;
  });
}

function isSessionExpired(session: Session): boolean {
  const now = Date.now();
  if (session.expiresAt && new Date(session.expiresAt).getTime() < now) return true;
  if (session.idleDeadline && new Date(session.idleDeadline).getTime() < now) return true;
  return false;
}

function backupSummary(data: Record<string, unknown>): string {
  const count = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]).length : 0);
  return `${count("customers")} pelanggan, ${count("orders")} pesanan, ${count("users")} akun`;
}

/**
 * Fallback katalog lokal agar mode demo tetap berfungsi tanpa backend.
 * Dipakai hanya ketika tabel produk Supabase kosong / tidak terjangkau.
 */
function localCategoriesFallback(): CategoryRow[] {
  const stamp = new Date().toISOString();
  return (Object.keys(CATEGORY_LABEL) as Array<keyof typeof CATEGORY_LABEL>).map((slug) => ({
    id: slug,
    name: CATEGORY_LABEL[slug],
    slug,
    description: null,
    icon: null,
    created_at: stamp,
  }));
}

function localProductsFallback(): ProductWithInventory[] {
  const stamp = new Date().toISOString();
  return SEED_PRODUCTS.map((product) => ({
    id: product.id,
    category_id: product.category,
    name: product.name,
    slug: product.id,
    description: product.description,
    price: product.price,
    unit: product.unit,
    storage_temp: product.storageTemp,
    image_url: "",
    is_active: true,
    created_at: stamp,
    updated_at: stamp,
    category: {
      id: product.category,
      name: CATEGORY_LABEL[product.category],
      slug: product.category,
      description: null,
      icon: null,
      created_at: stamp,
    },
    inventory: null,
    stock: product.stock,
  }));
}

interface LoginResult {
  ok: boolean;
  error?: string;
}

interface ActionContext {
  actorId?: string;
  actorName?: string;
}

interface ProfilePatch {
  name?: string;
  phone?: string;
  title?: string;
}

interface ChangePasswordResult extends LoginResult {
  warning?: string;
}

interface BackupResult extends LoginResult {
  summary?: string;
}

interface PlaceOrderInput {
  customerId: string;
  items: OrderItem[];
  deliveryDate: string;
  deliveryAddress: string;
  notes: string;
}

interface CreateTicketInput {
  subject: string;
  category: TicketCategory;
  message: string;
}

interface AppContextValue {
  ready: boolean;
  users: User[];
  customers: Customer[];
  products: FrozenProduct[];
  orders: CustomerOrder[];
  activities: CustomerActivity[];
  tickets: SupportTicket[];
  currentUser: User | null;
  linkedCustomer: Customer | null;
  isAdmin: boolean;
  isStaff: boolean;
  isCustomer: boolean;
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  registerCustomer: (input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    address?: string;
  }) => LoginResult;
  dbProducts: ProductWithInventory[];
  dbCategories: CategoryRow[];
  dbOrders: OrderWithItems[];
  refreshDbProducts: () => Promise<void>;
  refreshDbOrders: () => Promise<void>;
  refreshDbCategories: () => Promise<void>;
  login: (email: string, password: string, remember?: boolean) => LoginResult;
  logout: () => void;
  touchSession: () => void;
  sessionExpiresAt: string | null;
  updateOwnProfile: (patch: ProfilePatch) => LoginResult;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => ChangePasswordResult;
  adminResetPassword: (userId: string) => { ok: boolean; temporaryPassword?: string; error?: string };
  requestPasswordReset: (email: string) => { ok: boolean; code?: string; error?: string };
  resetPasswordWithCode: (
    email: string,
    code: string,
    newPassword: string,
    confirmPassword: string,
  ) => LoginResult;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  auditLog: AuditLogEntry[];
  logAudit: (action: AuditAction, detail: string, context?: ActionContext) => void;
  exportBackup: () => string;
  importBackup: (raw: string) => BackupResult;
  addCustomer: (input: CustomerInput) => Customer;
  updateCustomer: (id: string, input: CustomerInput) => void;
  updateCustomerStatus: (id: string, status: CustomerStatus) => void;
  updateOwnCustomerProfile: (
    patch: Pick<Customer, "name" | "phone" | "email" | "city" | "address" | "notes">,
  ) => void;
  deleteCustomer: (id: string) => void;
  addUser: (input: UserInput) => LoginResult;
  deleteUser: (id: string) => LoginResult;
  placeOrder: (input: PlaceOrderInput) => CustomerOrder | null;
  updateOrderStatus: (id: string, status: OrderStatus) => void;
  addActivity: (input: {
    customerId: string;
    type: ActivityType;
    title: string;
    description: string;
  }) => void;
  createTicket: (input: CreateTicketInput) => SupportTicket | null;
  updateTicketStatus: (id: string, status: TicketStatus, reply?: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [dbProducts, setDbProducts] = useState<ProductWithInventory[]>([]);
  const [dbCategories, setDbCategories] = useState<CategoryRow[]>([]);
  const [dbOrders, setDbOrders] = useState<OrderWithItems[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const resetRequestRef = useRef<ResetRequest | null>(null);

  const refreshDbProducts = useCallback(async () => {
    try {
      let prods = await getProducts(true);
      if (prods.length === 0) prods = localProductsFallback();
      setDbProducts(prods);
    } catch (e) {
      console.warn("Error refreshing products:", e);
      setDbProducts(localProductsFallback());
    }
  }, []);

  const refreshDbCategories = useCallback(async () => {
    try {
      let cats = await getCategories();
      if (cats.length === 0) cats = localCategoriesFallback();
      setDbCategories(cats);
    } catch (e) {
      console.warn("Error refreshing categories:", e);
    }
  }, []);

  const refreshDbOrders = useCallback(async () => {
    try {
      const ords = await getOrders();
      setDbOrders(ords);
    } catch (e) {
      console.warn("Error refreshing orders:", e);
    }
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    refreshDbProducts();
    refreshDbCategories();
    refreshDbOrders();
  }, [currentUserId, refreshDbProducts, refreshDbCategories, refreshDbOrders]);

  useEffect(() => {
    const storedCart = readJSON<CartItem[]>(KEYS.cart, []);
    setCart(storedCart);
  }, []);

  const persistCart = useCallback((next: CartItem[]) => {
    setCart(next);
    writeJSON(KEYS.cart, next);
  }, []);

  const addToCart = useCallback(
    (item: CartItem) => {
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
    },
    [],
  );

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

  useEffect(() => {
    const storedUsers = readJSON<User[] | null>(KEYS.users, null);
    const storedCustomers = readJSON<Customer[] | null>(KEYS.customers, null);
    const storedOrders = readJSON<CustomerOrder[] | null>(KEYS.orders, null);
    const storedActivities = readJSON<CustomerActivity[] | null>(KEYS.activities, null);
    const storedTickets = readJSON<SupportTicket[] | null>(KEYS.tickets, null);
    const storedSession = readJSON<Session | null>(KEYS.session, null);
    const storedSettings = readJSON<AppSettings | null>(KEYS.settings, null);
    const storedAudit = readJSON<AuditLogEntry[] | null>(KEYS.audit, null);

    // Pastikan akun demo pelanggan selalu tersedia meskipun browser sudah pernah menyimpan data versi lama
    let nextUsers = migrateUsers(storedUsers ?? SEED_USERS);
    if (storedUsers && !storedUsers.some((u) => u.id === "usr_customer")) {
      const demoCustomerUser = SEED_USERS.find((u) => u.id === "usr_customer");
      if (demoCustomerUser) {
        nextUsers = [...nextUsers, ...migrateUsers([demoCustomerUser])];
      }
    }

    const nextCustomers = storedCustomers ?? SEED_CUSTOMERS;
    const nextOrders = storedOrders ?? SEED_ORDERS;
    const nextActivities = storedActivities ?? SEED_ACTIVITIES;
    const nextTickets = storedTickets ?? SEED_TICKETS;
    const nextSettings = storedSettings ?? DEFAULT_SETTINGS;
    const nextAudit = storedAudit ?? [];

    writeJSON(KEYS.users, nextUsers);
    if (!storedCustomers) writeJSON(KEYS.customers, nextCustomers);
    if (!storedOrders) writeJSON(KEYS.orders, nextOrders);
    if (!storedActivities) writeJSON(KEYS.activities, nextActivities);
    if (!storedTickets) writeJSON(KEYS.tickets, nextTickets);
    if (!storedSettings) writeJSON(KEYS.settings, nextSettings);
    if (!storedAudit) writeJSON(KEYS.audit, nextAudit);

    setUsers(nextUsers);
    setCustomers(nextCustomers);
    setOrders(nextOrders);
    setActivities(nextActivities);
    setTickets(nextTickets);
    setSettings(nextSettings);
    setAuditLog(nextAudit);

    if (storedSession && nextUsers.some((u) => u.id === storedSession.userId)) {
      if (isSessionExpired(storedSession)) {
        window.localStorage.removeItem(KEYS.session);
      } else {
        setCurrentUserId(storedSession.userId);
        setSessionExpiresAt(storedSession.expiresAt ?? null);
      }
    }
    setReady(true);
  }, []);

  const persistUsers = useCallback((next: User[]) => {
    setUsers(next);
    writeJSON(KEYS.users, next);
  }, []);

  const persistCustomers = useCallback((next: Customer[]) => {
    setCustomers(next);
    writeJSON(KEYS.customers, next);
  }, []);

  const persistOrders = useCallback((next: CustomerOrder[]) => {
    setOrders(next);
    writeJSON(KEYS.orders, next);
  }, []);

  const persistActivities = useCallback((next: CustomerActivity[]) => {
    setActivities(next);
    writeJSON(KEYS.activities, next);
  }, []);

  const persistTickets = useCallback((next: SupportTicket[]) => {
    setTickets(next);
    writeJSON(KEYS.tickets, next);
  }, []);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? null,
    [users, currentUserId],
  );

  const linkedCustomer = useMemo(() => {
    if (!currentUser || currentUser.role !== "customer") return null;
    if (currentUser.customerId) {
      const matched = customers.find((c) => c.id === currentUser.customerId);
      if (matched) return matched;
    }
    return (
      customers.find(
        (c) => c.email.toLowerCase() === currentUser.email.toLowerCase(),
      ) ?? customers[0] ?? null
    );
  }, [currentUser, customers]);

  const logAudit = useCallback(
    (action: AuditAction, detail: string, context?: ActionContext) => {
      const actorId = context?.actorId ?? currentUser?.id ?? "system";
      const actorName = context?.actorName ?? currentUser?.name ?? "Sistem";
      const entry: AuditLogEntry = {
        id: uid("aud"),
        action,
        actorId,
        actorName,
        detail,
        createdAt: new Date().toISOString(),
      };
      setAuditLog((prev) => {
        const next = [entry, ...prev].slice(0, AUDIT_LIMIT);
        writeJSON(KEYS.audit, next);
        return next;
      });
    },
    [currentUser],
  );

  const login = useCallback(
    (email: string, password: string, remember = false): LoginResult => {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (
        !found ||
        !found.passwordSalt ||
        !found.passwordHash ||
        !verifyPassword(password, found.passwordSalt, found.passwordHash)
      ) {
        return { ok: false, error: "Email atau kata sandi tidak sesuai." };
      }
      const stamp = new Date();
      const expiry = buildSessionExpiry(remember, stamp.getTime());
      const session: Session = {
        userId: found.id,
        loginAt: stamp.toISOString(),
        remember,
        ...expiry,
      };
      writeJSON(KEYS.session, session);
      setCurrentUserId(found.id);
      setSessionExpiresAt(session.expiresAt ?? null);
      logAudit("login", `Masuk sebagai ${found.email}`, {
        actorId: found.id,
        actorName: found.name,
      });
      return { ok: true };
    },
    [users, logAudit],
  );

  const logout = useCallback(() => {
    if (currentUser) {
      logAudit("logout", `Keluar dari akun ${currentUser.email}`);
    }
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
    setSessionExpiresAt(null);
  }, [currentUser, logAudit]);

  const touchSession = useCallback(() => {
    const session = readJSON<Session | null>(KEYS.session, null);
    if (!session) return;
    const now = Date.now();
    if (isSessionExpired(session)) {
      window.localStorage.removeItem(KEYS.session);
      setCurrentUserId(null);
      setSessionExpiresAt(null);
      return;
    }
    const expiry = buildSessionExpiry(Boolean(session.remember), now);
    const next: Session = {
      ...session,
      lastActiveAt: new Date(now).toISOString(),
      idleDeadline: expiry.idleDeadline,
    };
    writeJSON(KEYS.session, next);
  }, []);

  // Periksa masa berlaku sesi secara berkala dan perpanjang saat ada aktivitas.
  useEffect(() => {
    if (!currentUserId) return;
    let lastTouch = 0;
    const check = () => {
      const session = readJSON<Session | null>(KEYS.session, null);
      if (!session || isSessionExpired(session)) {
        window.localStorage.removeItem(KEYS.session);
        setCurrentUserId(null);
        setSessionExpiresAt(null);
      }
    };
    const onActivity = () => {
      const now = Date.now();
      if (now - lastTouch < 60_000) return;
      lastTouch = now;
      touchSession();
    };
    const interval = window.setInterval(check, 60_000);
    window.addEventListener("click", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("focus", onActivity);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("click", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("focus", onActivity);
    };
  }, [currentUserId, touchSession]);

  const updateOwnProfile = useCallback(
    (patch: ProfilePatch): LoginResult => {
      if (!currentUser) return { ok: false, error: "Anda belum masuk." };
      const nextName = patch.name !== undefined ? patch.name.trim() : currentUser.name;
      if (!nextName) return { ok: false, error: "Nama tidak boleh kosong." };
      persistUsers(
        users.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                name: nextName,
                phone: patch.phone !== undefined ? patch.phone.trim() : u.phone,
                title: patch.title !== undefined ? patch.title.trim() : u.title,
              }
            : u,
        ),
      );
      if (currentUser.role === "customer" && linkedCustomer) {
        persistCustomers(
          customers.map((c) =>
            c.id === linkedCustomer.id
              ? {
                  ...c,
                  name: nextName,
                  phone: patch.phone !== undefined ? patch.phone.trim() : c.phone,
                  updatedAt: new Date().toISOString(),
                }
              : c,
          ),
        );
      }
      logAudit("profile_update", "Memperbarui profil akun");
      return { ok: true };
    },
    [currentUser, users, persistUsers, linkedCustomer, customers, persistCustomers, logAudit],
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string, confirmPassword: string): ChangePasswordResult => {
      if (!currentUser || !currentUser.passwordSalt || !currentUser.passwordHash) {
        return { ok: false, error: "Anda belum masuk." };
      }
      if (!verifyPassword(currentPassword, currentUser.passwordSalt, currentUser.passwordHash)) {
        return { ok: false, error: "Kata sandi saat ini tidak sesuai." };
      }
      if (newPassword !== confirmPassword) {
        return { ok: false, error: "Konfirmasi kata sandi baru tidak sama." };
      }
      if (newPassword === currentPassword) {
        return { ok: false, error: "Kata sandi baru harus berbeda dari kata sandi lama." };
      }
      const strength = checkPasswordStrength(newPassword);
      if (!strength.ok) return { ok: false, error: strength.message };

      const salt = createSalt();
      const hash = hashPassword(newPassword, salt);
      persistUsers(
        users.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                passwordSalt: salt,
                passwordHash: hash,
                passwordUpdatedAt: new Date().toISOString(),
              }
            : u,
        ),
      );
      logAudit("password_change", "Mengubah kata sandi akun");
      return { ok: true, warning: strength.score < 4 ? strength.message : undefined };
    },
    [currentUser, users, persistUsers, logAudit],
  );

  const adminResetPassword = useCallback(
    (userId: string) => {
      if (!currentUser || currentUser.role !== "admin") {
        return { ok: false, error: "Hanya admin yang dapat mereset kata sandi." };
      }
      const target = users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };

      const temporaryPassword = `Ecco-${createRecoveryCode()}`;
      const salt = createSalt();
      persistUsers(
        users.map((u) =>
          u.id === userId
            ? {
                ...u,
                passwordSalt: salt,
                passwordHash: hashPassword(temporaryPassword, salt),
                passwordUpdatedAt: new Date().toISOString(),
              }
            : u,
        ),
      );
      logAudit("password_reset", `Mereset kata sandi ${target.email}`, {
        actorId: currentUser.id,
        actorName: currentUser.name,
      });
      return { ok: true, temporaryPassword };
    },
    [currentUser, users, persistUsers, logAudit],
  );

  const requestPasswordReset = useCallback(
    (email: string) => {
      const normalized = email.trim().toLowerCase();
      if (!normalized) return { ok: false, error: "Masukkan email akun Anda." };
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found) return { ok: false, error: "Email tidak terdaftar pada sistem ini." };
      const code = createRecoveryCode();
      resetRequestRef.current = {
        email: normalized,
        code,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      };
      return { ok: true, code };
    },
    [users],
  );

  const resetPasswordWithCode = useCallback(
    (
      email: string,
      code: string,
      newPassword: string,
      confirmPassword: string,
    ): LoginResult => {
      const normalized = email.trim().toLowerCase();
      const request = resetRequestRef.current;
      if (!request || request.email !== normalized) {
        return { ok: false, error: "Tidak ada permintaan reset untuk email ini." };
      }
      if (new Date(request.expiresAt).getTime() < Date.now()) {
        resetRequestRef.current = null;
        return { ok: false, error: "Kode reset kedaluwarsa. Minta kode baru." };
      }
      if (request.code !== code.trim()) {
        return { ok: false, error: "Kode reset tidak sesuai." };
      }
      if (newPassword !== confirmPassword) {
        return { ok: false, error: "Konfirmasi kata sandi tidak sama." };
      }
      const strength = checkPasswordStrength(newPassword);
      if (!strength.ok) return { ok: false, error: strength.message };

      const target = users.find((u) => u.email.toLowerCase() === normalized);
      if (!target) return { ok: false, error: "Email tidak terdaftar." };

      const salt = createSalt();
      persistUsers(
        users.map((u) =>
          u.id === target.id
            ? {
                ...u,
                passwordSalt: salt,
                passwordHash: hashPassword(newPassword, salt),
                passwordUpdatedAt: new Date().toISOString(),
              }
            : u,
        ),
      );
      resetRequestRef.current = null;
      logAudit("password_reset", `Reset kata sandi mandiri untuk ${target.email}`, {
        actorId: target.id,
        actorName: target.name,
      });
      return { ok: true };
    },
    [users, persistUsers, logAudit],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        writeJSON(KEYS.settings, next);
        return next;
      });
      logAudit("settings_update", "Memperbarui pengaturan perusahaan");
    },
    [logAudit],
  );

  const exportBackup = useCallback(() => {
    const data: Record<string, unknown> = {};
    (Object.keys(KEYS) as Array<keyof typeof KEYS>).forEach((name) => {
      data[name] = readJSON(KEYS[name], null);
    });
    const payload: BackupPayload = {
      app: "ecco-crm",
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };
    logAudit("backup_export", "Mengekspor cadangan data");
    return JSON.stringify(payload, null, 2);
  }, [logAudit]);

  const importBackup = useCallback(
    (raw: string): BackupResult => {
      let payload: BackupPayload;
      try {
        payload = JSON.parse(raw) as BackupPayload;
      } catch {
        return { ok: false, error: "File bukan JSON yang valid." };
      }
      if (!payload || payload.app !== "ecco-crm" || typeof payload.data !== "object" || !payload.data) {
        return { ok: false, error: `Format cadangan ${BUSINESS.brandName} tidak dikenali.` };
      }
      const data = payload.data as Record<string, unknown>;
      const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]) : null);

      const rawUsers = list("users");
      const rawCustomers = list("customers");
      if (!rawUsers || !rawCustomers) {
        return { ok: false, error: "Cadangan tidak memuat data akun atau pelanggan." };
      }

      const nextUsers = migrateUsers(rawUsers as User[]);
      const nextCustomers = rawCustomers as Customer[];
      const nextOrders = (list("orders") as CustomerOrder[] | null) ?? [];
      const nextActivities = (list("activities") as CustomerActivity[] | null) ?? [];
      const nextTickets = (list("tickets") as SupportTicket[] | null) ?? [];
      const nextCart = (list("cart") as CartItem[] | null) ?? [];
      const nextSettings = (data.settings as AppSettings | null) ?? DEFAULT_SETTINGS;

      writeJSON(KEYS.users, nextUsers);
      writeJSON(KEYS.customers, nextCustomers);
      writeJSON(KEYS.orders, nextOrders);
      writeJSON(KEYS.activities, nextActivities);
      writeJSON(KEYS.tickets, nextTickets);
      writeJSON(KEYS.cart, nextCart);
      writeJSON(KEYS.settings, nextSettings);

      setUsers(nextUsers);
      setCustomers(nextCustomers);
      setOrders(nextOrders);
      setActivities(nextActivities);
      setTickets(nextTickets);
      setCart(nextCart);
      setSettings(nextSettings);
      logAudit("backup_import", `Mengimpor cadangan tanggal ${new Date(payload.exportedAt).toLocaleString("id-ID")}`);
      return { ok: true, summary: backupSummary(data) };
    },
    [logAudit],
  );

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
    (id: string, status: CustomerStatus) => {
      persistCustomers(
        customers.map((c) =>
          c.id === id ? { ...c, status, updatedAt: new Date().toISOString() } : c,
        ),
      );
    },
    [customers, persistCustomers],
  );

  const updateOwnCustomerProfile = useCallback(
    (patch: Pick<Customer, "name" | "phone" | "email" | "city" | "address" | "notes">) => {
      if (!linkedCustomer) return;
      persistCustomers(
        customers.map((c) =>
          c.id === linkedCustomer.id
            ? { ...c, ...patch, updatedAt: new Date().toISOString() }
            : c,
        ),
      );
      if (currentUser && patch.name.trim()) {
        persistUsers(
          users.map((u) =>
            u.id === currentUser.id ? { ...u, name: patch.name.trim() } : u,
          ),
        );
      }
    },
    [linkedCustomer, customers, persistCustomers, currentUser, users, persistUsers],
  );

  const deleteCustomer = useCallback(
    (id: string) => {
      persistCustomers(customers.filter((c) => c.id !== id));
    },
    [customers, persistCustomers],
  );

  const addUser = useCallback(
    (input: UserInput): LoginResult => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, error: "Email sudah digunakan oleh pengguna lain." };
      }
      const strength = checkPasswordStrength(input.password);
      if (!strength.ok) return { ok: false, error: strength.message };

      const salt = createSalt();
      const user: User = {
        id: uid("usr"),
        name: input.name.trim(),
        email,
        role: input.role,
        title: input.title.trim(),
        phone: input.phone,
        customerId: input.customerId,
        createdAt: new Date().toISOString(),
        passwordSalt: salt,
        passwordHash: hashPassword(input.password, salt),
        passwordUpdatedAt: new Date().toISOString(),
      };
      persistUsers([...users, user]);
      logAudit("user_create", `Menambahkan akun ${email}`);
      return { ok: true };
    },
    [users, persistUsers, logAudit],
  );

  const deleteUser = useCallback(
    (id: string): LoginResult => {
      if (id === currentUserId) {
        return { ok: false, error: "Anda tidak dapat menghapus akun yang sedang digunakan." };
      }
      persistUsers(users.filter((u) => u.id !== id));
      logAudit("user_delete", `Menghapus akun ${users.find((u) => u.id === id)?.email ?? id}`);
      return { ok: true };
    },
    [users, currentUserId, persistUsers, logAudit],
  );

  const placeOrder = useCallback(
    (input: PlaceOrderInput): CustomerOrder | null => {
      const customer = customers.find((c) => c.id === input.customerId);
      if (!customer || input.items.length === 0) return null;
      const stamp = new Date().toISOString();
      const totalAmount = input.items.reduce((sum, item) => sum + item.qty * item.price, 0);
      const seq = String(orders.length + 147).padStart(4, "0");
      const order: CustomerOrder = {
        id: uid("ord"),
        orderNumber: `PO-2026-${seq}`,
        customerId: customer.id,
        customerName: customer.name,
        company: customer.company,
        items: input.items,
        totalAmount,
        status: "menunggu",
        deliveryDate: input.deliveryDate,
        deliveryAddress: input.deliveryAddress.trim() || customer.address || customer.city,
        notes: input.notes.trim(),
        coldChainTemp: "-18.2°C",
        createdAt: stamp,
        updatedAt: stamp,
      };
      persistOrders([order, ...orders]);

      const activity: CustomerActivity = {
        id: uid("act"),
        customerId: customer.id,
        type: "pengiriman",
        title: `Pesanan Baru ${order.orderNumber}`,
        description: `${input.items.length} item produk dipesan senilai Rp ${totalAmount.toLocaleString("id-ID")}.`,
        authorName: currentUser?.name ?? customer.name,
        createdAt: stamp,
      };
      persistActivities([activity, ...activities]);

      return order;
    },
    [customers, orders, persistOrders, activities, persistActivities, currentUser],
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderStatus) => {
      const stamp = new Date().toISOString();
      persistOrders(
        orders.map((o) => (o.id === id ? { ...o, status, updatedAt: stamp } : o)),
      );
      logAudit("order_status", `Mengubah status pesanan ${id} menjadi ${status}`);
    },
    [orders, persistOrders, logAudit],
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
    [activities, persistActivities, currentUser],
  );

  const createTicket = useCallback(
    (input: CreateTicketInput): SupportTicket | null => {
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

  const registerCustomer = useCallback(
    (input: {
      name: string;
      email: string;
      password: string;
      phone: string;
      address?: string;
    }): LoginResult => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return {
          ok: false,
          error: "Email sudah terdaftar. Silakan gunakan email lain atau masuk.",
        };
      }
      const strength = checkPasswordStrength(input.password);
      if (!strength.ok) return { ok: false, error: strength.message };

      const newUserId = uid("usr_cust");
      const salt = createSalt();
      const newUser: User = {
        id: newUserId,
        name: input.name.trim(),
        email,
        role: "customer",
        title: `Pelanggan ${BUSINESS.brandName}`,
        phone: input.phone.trim(),
        createdAt: new Date().toISOString(),
        passwordSalt: salt,
        passwordHash: hashPassword(input.password, salt),
        passwordUpdatedAt: new Date().toISOString(),
      };
      persistUsers([...users, newUser]);
      const session: Session = {
        userId: newUserId,
        loginAt: new Date().toISOString(),
        remember: false,
        ...buildSessionExpiry(false),
      };
      writeJSON(KEYS.session, session);
      setCurrentUserId(newUserId);
      setSessionExpiresAt(session.expiresAt ?? null);
      return { ok: true };
    },
    [users, persistUsers],
  );

  const resetDemoData = useCallback(() => {
    persistUsers(migrateUsers(SEED_USERS));
    persistCustomers(SEED_CUSTOMERS);
    persistOrders(SEED_ORDERS);
    persistActivities(SEED_ACTIVITIES);
    persistTickets(SEED_TICKETS);
    persistCart([]);
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
    setSessionExpiresAt(null);
    logAudit("data_reset", "Mengatur ulang seluruh data ke kondisi demo");
  }, [
    persistUsers,
    persistCustomers,
    persistOrders,
    persistActivities,
    persistTickets,
    persistCart,
    logAudit,
  ]);

  const value: AppContextValue = {
    ready,
    users,
    customers,
    products: SEED_PRODUCTS,
    orders,
    activities,
    tickets,
    currentUser,
    linkedCustomer,
    isAdmin: currentUser?.role === "admin",
    isStaff: currentUser?.role === "staff",
    isCustomer: currentUser?.role === "customer",
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    registerCustomer,
    dbProducts,
    dbCategories,
    dbOrders,
    refreshDbProducts,
    refreshDbOrders,
    refreshDbCategories,
    login,
    logout,
    touchSession,
    sessionExpiresAt,
    updateOwnProfile,
    changePassword,
    adminResetPassword,
    requestPasswordReset,
    resetPasswordWithCode,
    settings,
    updateSettings,
    auditLog,
    logAudit,
    exportBackup,
    importBackup,
    addCustomer,
    updateCustomer,
    updateCustomerStatus,
    updateOwnCustomerProfile,
    deleteCustomer,
    addUser,
    deleteUser,
    placeOrder,
    updateOrderStatus,
    addActivity,
    createTicket,
    updateTicketStatus,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppProvider");
  return ctx;
}
