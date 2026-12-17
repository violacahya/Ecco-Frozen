"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { SEED_CUSTOMERS, SEED_EXPENSES, SEED_ORDERS, SEED_PRODUCTS, SEED_SUPPLIERS, SEED_USERS } from "./seed";
import type {
  Customer,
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
  Supplier,
  SupplierInput,
  User,
  UserInput,
} from "./types";
import { formatPhoneDisplay, localDayKey, uid } from "./utils";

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
  currentUser: User | null;
  currentCustomer: Customer | null;
  isAdmin: boolean;
  isStaff: boolean;
  isCustomer: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  registerCustomer: (input: RegisterCustomerInput) => Promise<LoginResult>;
  logout: () => void;
  addCustomer: (input: CustomerInput) => Customer;
  updateCustomer: (id: string, input: CustomerInput) => void;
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

    setUsers(nextUsers);
    setCustomers(nextCustomers);
    setOrders(nextOrders);
    setProducts(nextProducts);
    setPosOrders(nextPosOrders);
    setRestockLog(nextRestockLog);
    setExpenses(nextExpenses);
    setSuppliers(nextSuppliers);
    setCustomerPrices(nextCustomerPrices);
    if (session && nextUsers.some((u) => u.id === session.userId)) {
      setCurrentUserId(session.userId);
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

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? null,
    [users, currentUserId],
  );

  const currentCustomer = useMemo(() => {
    if (!currentUser || currentUser.role !== "customer") return null;
    return customers.find((c) => c.id === currentUser.customerId) ?? null;
  }, [customers, currentUser]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found) {
        return { ok: false, error: "Email atau kata sandi tidak sesuai." };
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
    [users],
  );

  const registerCustomer = useCallback(
    async (input: RegisterCustomerInput): Promise<LoginResult> => {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return {
          ok: false,
          error: "Email sudah terdaftar. Silakan gunakan email lain atau masuk ke akun Anda.",
        };
      }

      try {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...input,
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
          return { ok: false, error: payload.error ?? "Pendaftaran gagal. Silakan coba lagi." };
        }

        const stamp = new Date().toISOString();
        const customer: Customer = {
          id: uid("cst"),
          name: payload.data.name,
          company: payload.data.name,
          email: payload.data.email,
          phone: formatPhoneDisplay(payload.data.phone),
          city: "-",
          segment: "retail",
          status: "aktif",
          value: 0,
          notes: "Mendaftar mandiri melalui halaman registrasi portal pelanggan.",
          createdAt: stamp,
          updatedAt: stamp,
        };

        const user: User = {
          id: uid("usr"),
          name: payload.data.name,
          email: payload.data.email,
          password: payload.data.passwordHash,
          role: "customer",
          title: "Pelanggan Portal",
          customerId: customer.id,
          createdAt: stamp,
        };

        persistCustomers([customer, ...customers]);
        persistUsers([...users, user]);
        return { ok: true, user };
      } catch {
        return { ok: false, error: "Terjadi gangguan jaringan saat mendaftar. Silakan coba lagi." };
      }
    },
    [users, customers, persistCustomers, persistUsers],
  );

  const logout = useCallback(() => {
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
  }, []);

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

      const totalAmount = items.reduce((sum, item) => sum + item.price * item.qty, 0);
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
        change: input.paymentMethod === "tunai" ? input.change ?? 0 : 0,
        cashierName: currentUser?.name ?? "Kasir",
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
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
  }, [
    persistUsers,
    persistCustomers,
    persistOrders,
    persistProducts,
    persistPosOrders,
    persistRestockLog,
    persistExpenses,
    persistSuppliers,
    persistCustomerPrices,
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
    currentUser,
    currentCustomer,
    isAdmin: currentUser?.role === "admin",
    isStaff: currentUser?.role === "staff",
    isCustomer: currentUser?.role === "customer",
    login,
    registerCustomer,
    logout,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    resolvePrice,
    saveCustomerPrices,
    addOrder,
    updateOrderStatus,
    deleteOrder,
    createPosTransaction,
    restockProduct,
    addExpense,
    addProduct,
    updateProduct,
    addSupplier,
    updateSupplier,
    deleteSupplier,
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
