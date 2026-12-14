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
import {
  SEED_ACTIVITIES,
  SEED_CATEGORIES,
  SEED_CUSTOMERS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_TICKETS,
  SEED_USERS,
} from "./seed";
import {
  DEFAULT_SETTINGS,
  type ActivityType,
  type Customer,
  type CustomerActivity,
  type CustomerInput,
  type CustomerOrder,
  type CustomerStatus,
  type DiscountType,
  type FrozenProduct,
  type OrderItem,
  type OrderStatus,
  type Session,
  type StoreSettings,
  type SupportTicket,
  type TicketCategory,
  type TicketStatus,
  type User,
  type UserInput,
} from "./types";
import { uid } from "./utils";
import { calcDiscountAmount, calcPosTotals } from "./pos-utils";
import { frozenToProductWithInventory } from "./demo";
import { isSupabaseConfigured } from "./supabase/client";

import {
  getCategories,
  getOrders,
  getProducts,
} from "./supabase/service";
import type {
  CategoryRow,
  OrderWithItems,
  PosCheckoutInput,
  PosSaleItemRow,
  PosSaleWithItems,
  PosShiftCashMovementRow,
  PosShiftRow,
  ProductWithInventory,
  StockMovementRow,
  StockMovementType,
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
  settings: "ecco_settings_v1",
  demoProducts: "ecco_demo_products_v1",
  demoCategories: "ecco_demo_categories_v1",
  posSales: "ecco_pos_sales_v1",
  posShifts: "ecco_pos_shifts_v1",
  posShiftMovements: "ecco_pos_shift_cash_v1",
  stockMovements: "ecco_stock_movements_v1",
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

interface LoginResult {
  ok: boolean;
  error?: string;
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
  login: (email: string, password: string) => LoginResult;
  logout: () => void;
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
  // Kompatibilitas portal mitra lama
  currentCustomer: Customer | null;
  addOrder: (
    customerId: string,
    input: { product: string; quantity: number; notes: string },
  ) => CustomerOrder | null;
  // Pengaturan toko
  settings: StoreSettings;
  updateSettings: (patch: Partial<StoreSettings>) => void;
  // Data demo / POS lokal (localStorage)
  demoCategories: CategoryRow[];
  createDemoCategory: (input: {
    name: string;
    slug: string;
    description?: string;
  }) => CategoryRow;
  createDemoProduct: (input: {
    name: string;
    slug: string;
    sku?: string;
    barcode?: string;
    categoryId?: string | null;
    price: number;
    costPrice?: number | null;
    unit: string;
    storageTemp?: string;
    expiryDate?: string | null;
    batchNumber?: string | null;
    imageUrl?: string;
    description?: string;
    initialStock: number;
  }) => FrozenProduct;
  updateDemoProduct: (
    productId: string,
    patch: Partial<FrozenProduct>,
  ) => void;
  updateDemoProductStock: (
    productId: string,
    newQuantity: number,
    movementType?: StockMovementType,
    notes?: string,
    createdBy?: string | null,
  ) => void;
  posSales: PosSaleWithItems[];
  posShifts: PosShiftRow[];
  shiftCashMovements: PosShiftCashMovementRow[];
  stockMovements: StockMovementRow[];
  checkoutPosDemo: (
    input: PosCheckoutInput,
  ) => Promise<{ ok: boolean; error?: string; sale?: PosSaleWithItems }>;
  voidPosSaleDemo: (
    saleId: string,
    reason: string,
    voidedBy: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  openPosShiftDemo: (input: {
    cashierId: string;
    cashierName: string;
    openingCash: number;
  }) => Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }>;
  closePosShiftDemo: (input: {
    shiftId: string;
    closingCash: number;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }>;
  addShiftCashMovementDemo: (input: {
    shiftId: string;
    cashierId: string;
    type: "in" | "out";
    amount: number;
    notes?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    movement?: PosShiftCashMovementRow;
  }>;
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
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [demoProducts, setDemoProducts] = useState<FrozenProduct[]>(SEED_PRODUCTS);
  const [demoCategories, setDemoCategories] = useState<CategoryRow[]>(SEED_CATEGORIES);
  const [posSales, setPosSales] = useState<PosSaleWithItems[]>([]);
  const [posShifts, setPosShifts] = useState<PosShiftRow[]>([]);
  const [shiftCashMovements, setShiftCashMovements] = useState<
    PosShiftCashMovementRow[]
  >([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRow[]>([]);

  const refreshDbProducts = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setDbProducts(
        demoProducts.map((product) =>
          frozenToProductWithInventory(product, demoCategories),
        ),
      );
      return;
    }
    try {
      const prods = await getProducts(true);
      setDbProducts(prods);
    } catch (e) {
      console.warn("Error refreshing products:", e);
    }
  }, [demoProducts, demoCategories]);

  const refreshDbCategories = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setDbCategories(demoCategories);
      return;
    }
    try {
      const cats = await getCategories();
      setDbCategories(cats);
    } catch (e) {
      console.warn("Error refreshing categories:", e);
    }
  }, [demoCategories]);

  const refreshDbOrders = useCallback(async () => {
    try {
      const ords = await getOrders();
      setDbOrders(ords);
    } catch (e) {
      console.warn("Error refreshing orders:", e);
    }
  }, []);

  useEffect(() => {
    refreshDbProducts();
    refreshDbCategories();
    refreshDbOrders();
  }, [refreshDbProducts, refreshDbCategories, refreshDbOrders]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setDbProducts(
        demoProducts.map((product) =>
          frozenToProductWithInventory(product, demoCategories),
        ),
      );
      setDbCategories(demoCategories);
    }
  }, [demoProducts, demoCategories]);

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
    const session = readJSON<Session | null>(KEYS.session, null);
    const storedSettings = readJSON<Partial<StoreSettings> | null>(KEYS.settings, null);
    const storedDemoProducts = readJSON<FrozenProduct[] | null>(KEYS.demoProducts, null);
    const storedDemoCategories = readJSON<CategoryRow[] | null>(KEYS.demoCategories, null);
    const storedPosSales = readJSON<PosSaleWithItems[] | null>(KEYS.posSales, null);
    const storedPosShifts = readJSON<PosShiftRow[] | null>(KEYS.posShifts, null);
    const storedShiftMovements = readJSON<PosShiftCashMovementRow[] | null>(
      KEYS.posShiftMovements,
      null,
    );
    const storedStockMovements = readJSON<StockMovementRow[] | null>(
      KEYS.stockMovements,
      null,
    );

    // Pastikan akun demo pelanggan selalu tersedia meskipun browser sudah pernah menyimpan data versi lama
    let nextUsers = storedUsers ?? SEED_USERS;
    if (storedUsers && !storedUsers.some((u) => u.id === "usr_customer")) {
      const demoCustomerUser = SEED_USERS.find((u) => u.id === "usr_customer");
      if (demoCustomerUser) {
        nextUsers = [...storedUsers, demoCustomerUser];
        writeJSON(KEYS.users, nextUsers);
      }
    }

    const nextCustomers = storedCustomers ?? SEED_CUSTOMERS;
    const nextOrders = storedOrders ?? SEED_ORDERS;
    const nextActivities = storedActivities ?? SEED_ACTIVITIES;
    const nextTickets = storedTickets ?? SEED_TICKETS;

    const nextSettings: StoreSettings = { ...DEFAULT_SETTINGS, ...(storedSettings ?? {}) };
    const nextDemoProducts =
      storedDemoProducts && storedDemoProducts.length > 0
        ? storedDemoProducts
        : SEED_PRODUCTS;
    const nextDemoCategories =
      storedDemoCategories && storedDemoCategories.length > 0
        ? storedDemoCategories
        : SEED_CATEGORIES;
    const nextPosSales = storedPosSales ?? [];
    const nextPosShifts = storedPosShifts ?? [];
    const nextShiftMovements = storedShiftMovements ?? [];
    const nextStockMovements = storedStockMovements ?? [];

    if (!storedUsers) writeJSON(KEYS.users, nextUsers);
    if (!storedCustomers) writeJSON(KEYS.customers, nextCustomers);
    if (!storedOrders) writeJSON(KEYS.orders, nextOrders);
    if (!storedActivities) writeJSON(KEYS.activities, nextActivities);
    if (!storedTickets) writeJSON(KEYS.tickets, nextTickets);
    if (!storedSettings) writeJSON(KEYS.settings, nextSettings);
    if (!storedDemoProducts) writeJSON(KEYS.demoProducts, nextDemoProducts);
    if (!storedDemoCategories) writeJSON(KEYS.demoCategories, nextDemoCategories);
    if (!storedPosSales) writeJSON(KEYS.posSales, nextPosSales);
    if (!storedPosShifts) writeJSON(KEYS.posShifts, nextPosShifts);
    if (!storedShiftMovements) writeJSON(KEYS.posShiftMovements, nextShiftMovements);
    if (!storedStockMovements) writeJSON(KEYS.stockMovements, nextStockMovements);

    setUsers(nextUsers);
    setCustomers(nextCustomers);
    setOrders(nextOrders);
    setActivities(nextActivities);
    setTickets(nextTickets);
    setSettings(nextSettings);
    setDemoProducts(nextDemoProducts);
    setDemoCategories(nextDemoCategories);
    setPosSales(nextPosSales);
    setPosShifts(nextPosShifts);
    setShiftCashMovements(nextShiftMovements);
    setStockMovements(nextStockMovements);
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

  const login = useCallback(
    (email: string, password: string): LoginResult => {
      const normalized = email.trim().toLowerCase();
      const found = users.find(
        (u) => u.email.toLowerCase() === normalized && u.password === password,
      );
      if (!found) {
        return { ok: false, error: "Email atau kata sandi tidak sesuai." };
      }
      const session: Session = { userId: found.id, loginAt: new Date().toISOString() };
      writeJSON(KEYS.session, session);
      setCurrentUserId(found.id);
      return { ok: true };
    },
    [users],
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
      const user: User = {
        ...input,
        email,
        id: uid("usr"),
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
        quantity: input.items.reduce((sum, item) => sum + item.qty, 0),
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
    },
    [orders, persistOrders],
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
        authorName: currentUser?.name ?? "Tim Ecco CRM",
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
      const newUserId = uid("usr_cust");
      const newUser: User = {
        id: newUserId,
        name: input.name.trim(),
        email,
        password: input.password,
        role: "customer",
        title: "Pelanggan Ecco Frozen",
        createdAt: new Date().toISOString(),
      };
      persistUsers([...users, newUser]);
      const session: Session = { userId: newUserId, loginAt: new Date().toISOString() };
      writeJSON(KEYS.session, session);
      setCurrentUserId(newUserId);
      return { ok: true };
    },
    [users, persistUsers],
  );

  const resetDemoData = useCallback(() => {
    persistUsers(SEED_USERS);
    persistCustomers(SEED_CUSTOMERS);
    persistOrders(SEED_ORDERS);
    persistActivities(SEED_ACTIVITIES);
    persistTickets(SEED_TICKETS);
    persistCart([]);
    writeJSON(KEYS.settings, DEFAULT_SETTINGS);
    writeJSON(KEYS.demoProducts, SEED_PRODUCTS);
    writeJSON(KEYS.demoCategories, SEED_CATEGORIES);
    writeJSON(KEYS.posSales, []);
    writeJSON(KEYS.posShifts, []);
    writeJSON(KEYS.posShiftMovements, []);
    writeJSON(KEYS.stockMovements, []);
    setSettings(DEFAULT_SETTINGS);
    setDemoProducts(SEED_PRODUCTS);
    setDemoCategories(SEED_CATEGORIES);
    setPosSales([]);
    setPosShifts([]);
    setShiftCashMovements([]);
    setStockMovements([]);
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
  }, [persistUsers, persistCustomers, persistOrders, persistActivities, persistTickets, persistCart]);

  const updateSettings = useCallback((patch: Partial<StoreSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeJSON(KEYS.settings, next);
      return next;
    });
  }, []);

  const addOrder = useCallback(
    (
      customerId: string,
      input: { product: string; quantity: number; notes: string },
    ): CustomerOrder | null => {
      const customer = customers.find((c) => c.id === customerId);
      if (!customer) return null;
      const stamp = new Date().toISOString();
      const seq = String(orders.length + 147).padStart(4, "0");
      const order: CustomerOrder = {
        id: uid("ord"),
        orderNumber: `PO-2026-${seq}`,
        customerId: customer.id,
        customerName: customer.name,
        company: customer.company,
        items: [],
        totalAmount: 0,
        status: "menunggu",
        deliveryDate: new Date().toISOString().slice(0, 10),
        deliveryAddress: customer.address || customer.city,
        notes: input.notes.trim(),
        coldChainTemp: "-18.2°C",
        product: input.product,
        quantity: input.quantity,
        createdAt: stamp,
        updatedAt: stamp,
      };
      persistOrders([order, ...orders]);
      return order;
    },
    [customers, orders, persistOrders],
  );

  const createDemoCategory = useCallback(
    (input: { name: string; slug: string; description?: string }): CategoryRow => {
      const category: CategoryRow = {
        id: uid("cat"),
        name: input.name.trim(),
        slug: input.slug.trim() || input.name.trim().toLowerCase().replace(/\s+/g, "-"),
        description: input.description?.trim() || null,
        icon: "PackageIcon",
        created_at: new Date().toISOString(),
      };
      setDemoCategories((prev) => {
        const next = [...prev, category];
        writeJSON(KEYS.demoCategories, next);
        return next;
      });
      return category;
    },
    [],
  );

  const createDemoProduct = useCallback(
    (input: {
      name: string;
      slug: string;
      sku?: string;
      barcode?: string;
      categoryId?: string | null;
      price: number;
      costPrice?: number | null;
      unit: string;
      storageTemp?: string;
      expiryDate?: string | null;
      batchNumber?: string | null;
      imageUrl?: string;
      description?: string;
      initialStock: number;
    }): FrozenProduct => {
      const category = demoCategories.find((cat) => cat.id === input.categoryId);
      const product: FrozenProduct = {
        id: uid("prd"),
        sku: input.sku || input.slug,
        barcode: input.barcode || undefined,
        name: input.name.trim(),
        category: (category?.slug as FrozenProduct["category"]) || "olahan",
        categoryId: input.categoryId || undefined,
        unit: input.unit.trim() || "pack",
        price: input.price,
        costPrice: input.costPrice ?? undefined,
        minOrder: 1,
        storageTemp: input.storageTemp || "-18°C",
        stock: Math.max(0, input.initialStock),
        minStockAlert: settings.minStockAlert,
        description: input.description?.trim() || "",
        expiryDate: input.expiryDate || undefined,
        batchNumber: input.batchNumber || undefined,
        isActive: true,
      };
      setDemoProducts((prev) => {
        const next = [product, ...prev];
        writeJSON(KEYS.demoProducts, next);
        return next;
      });
      if (product.stock > 0) {
        const movement: StockMovementRow = {
          id: uid("stm"),
          product_id: product.id,
          product_name: product.name,
          type: "initial",
          quantity_change: product.stock,
          stock_before: 0,
          stock_after: product.stock,
          reference_id: product.id,
          reference_number: "STOK-AWAL",
          notes: "Stok awal saat produk dibuat",
          created_by: currentUser?.name ?? null,
          created_at: new Date().toISOString(),
        };
        setStockMovements((prev) => {
          const next = [movement, ...prev];
          writeJSON(KEYS.stockMovements, next);
          return next;
        });
      }
      return product;
    },
    [demoCategories, settings.minStockAlert, currentUser],
  );

  const updateDemoProduct = useCallback(
    (productId: string, patch: Partial<FrozenProduct>) => {
      setDemoProducts((prev) => {
        const next = prev.map((product) =>
          product.id === productId ? { ...product, ...patch } : product,
        );
        writeJSON(KEYS.demoProducts, next);
        return next;
      });
    },
    [],
  );

  const updateDemoProductStock = useCallback(
    (
      productId: string,
      newQuantity: number,
      movementType?: StockMovementType,
      notes?: string,
      createdBy?: string | null,
    ) => {
      const product = demoProducts.find((item) => item.id === productId);
      if (!product) return;
      const nextQty = Math.max(0, newQuantity);
      const delta = nextQty - product.stock;
      setDemoProducts((prev) => {
        const next = prev.map((item) =>
          item.id === productId ? { ...item, stock: nextQty } : item,
        );
        writeJSON(KEYS.demoProducts, next);
        return next;
      });
      if (delta !== 0) {
        const movement: StockMovementRow = {
          id: uid("stm"),
          product_id: product.id,
          product_name: product.name,
          type: movementType || (delta > 0 ? "restock" : "adjustment"),
          quantity_change: delta,
          stock_before: product.stock,
          stock_after: nextQty,
          reference_id: null,
          reference_number: movementType === "restock" ? "RESTOCK-MANUAL" : "OPNAME",
          notes: notes || (delta > 0 ? "Restok manual" : "Penyesuaian stok (opname)"),
          created_by: createdBy ?? null,
          created_at: new Date().toISOString(),
        };
        setStockMovements((prev) => {
          const next = [movement, ...prev];
          writeJSON(KEYS.stockMovements, next);
          return next;
        });
      }
    },
    [demoProducts],
  );

  const checkoutPosDemo = useCallback(
    async (
      input: PosCheckoutInput,
    ): Promise<{ ok: boolean; error?: string; sale?: PosSaleWithItems }> => {
      if (!input.items || input.items.length === 0) {
        return { ok: false, error: "Keranjang kasir kosong." };
      }

      const verifiedLines: Array<{
        product: FrozenProduct;
        productId: string;
        productName: string;
        unit: string;
        price: number;
        quantity: number;
        subtotal: number;
        discountAmount: number;
      }> = [];

      for (const requested of input.items) {
        const product = demoProducts.find((item) => item.id === requested.productId);
        if (!product) {
          return {
            ok: false,
            error: `Produk ID '${requested.productId}' tidak ditemukan.`,
          };
        }
        if (product.isActive === false) {
          return { ok: false, error: `Produk '${product.name}' sedang nonaktif.` };
        }
        const quantity = Math.max(0, Math.floor(Number(requested.quantity) || 0));
        if (quantity <= 0) {
          return { ok: false, error: `Jumlah '${product.name}' tidak valid.` };
        }
        if (product.stock < quantity) {
          return {
            ok: false,
            error: `Stok '${product.name}' tidak mencukupi (Tersedia: ${product.stock}, Diminta: ${quantity}).`,
          };
        }
        const subtotal = product.price * quantity;
        const discountAmount = calcDiscountAmount(
          subtotal,
          requested.discountType,
          requested.discountValue,
        );
        verifiedLines.push({
          product,
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          price: product.price,
          quantity,
          subtotal,
          discountAmount,
        });
      }

      const totals = calcPosTotals(
        verifiedLines.map((line) => ({
          price: line.price,
          quantity: line.quantity,
          discountType:
            input.items.find((item) => item.productId === line.productId)
              ?.discountType,
          discountValue:
            input.items.find((item) => item.productId === line.productId)
              ?.discountValue,
        })),
        input.discountType,
        input.discountValue,
        input.taxEnabled,
        input.taxPercent,
      );

      if (input.paymentMethod === "tunai" && input.amountPaid < totals.totalAmount) {
        return {
          ok: false,
          error: `Uang pembayaran (Rp ${input.amountPaid.toLocaleString("id-ID")}) kurang dari total belanja (Rp ${totals.totalAmount.toLocaleString("id-ID")}).`,
        };
      }

      const changeAmount =
        input.paymentMethod === "tunai"
          ? Math.max(0, input.amountPaid - totals.totalAmount)
          : 0;
      const nowIso = new Date().toISOString();
      const stamp = nowIso.slice(0, 10).replace(/-/g, "");
      const saleId = uid("pos");
      const saleNumber = `POS-${stamp}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const saleItems: PosSaleItemRow[] = verifiedLines.map((line) => ({
        id: uid("psi"),
        sale_id: saleId,
        product_id: line.productId,
        product_name: line.productName,
        unit: line.unit,
        price: line.price,
        quantity: line.quantity,
        subtotal: line.subtotal,
        discount_amount: line.discountAmount,
        created_at: nowIso,
      }));

      const sale: PosSaleWithItems = {
        id: saleId,
        sale_number: saleNumber,
        cashier_id: input.cashierId,
        cashier_name: input.cashierName,
        subtotal: totals.subtotal,
        discount_amount: totals.discountTotal,
        tax_amount: totals.taxAmount,
        total_amount: totals.totalAmount,
        payment_method: input.paymentMethod,
        amount_paid:
          input.paymentMethod === "tunai" ? input.amountPaid : totals.totalAmount,
        change_amount: changeAmount,
        customer_name: input.customerName?.trim() || null,
        customer_phone: input.customerPhone?.trim() || null,
        shift_id: input.shiftId ?? null,
        status: "selesai",
        void_reason: null,
        voided_at: null,
        voided_by: null,
        notes: input.notes?.trim() || null,
        created_at: nowIso,
        items: saleItems,
      };

      const nextProducts = demoProducts.map((product) => {
        const line = verifiedLines.find((item) => item.productId === product.id);
        return line ? { ...product, stock: product.stock - line.quantity } : product;
      });
      setDemoProducts(nextProducts);
      writeJSON(KEYS.demoProducts, nextProducts);

      setPosSales((prev) => {
        const next = [sale, ...prev];
        writeJSON(KEYS.posSales, next);
        return next;
      });

      const movements: StockMovementRow[] = verifiedLines.map((line) => ({
        id: uid("stm"),
        product_id: line.productId,
        product_name: line.productName,
        type: "pos_sale",
        quantity_change: -line.quantity,
        stock_before: line.product.stock,
        stock_after: line.product.stock - line.quantity,
        reference_id: saleId,
        reference_number: saleNumber,
        notes: `Penjualan POS ${saleNumber}`,
        created_by: input.cashierName,
        created_at: nowIso,
      }));
      setStockMovements((prev) => {
        const next = [...movements, ...prev];
        writeJSON(KEYS.stockMovements, next);
        return next;
      });

      return { ok: true, sale };
    },
    [demoProducts],
  );

  const voidPosSaleDemo = useCallback(
    async (
      saleId: string,
      reason: string,
      voidedBy: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const sale = posSales.find((item) => item.id === saleId);
      if (!sale) return { ok: false, error: "Transaksi tidak ditemukan." };
      if (sale.status === "void") {
        return { ok: false, error: "Transaksi sudah dibatalkan." };
      }

      const nowIso = new Date().toISOString();
      const restoreMap = new Map<string, number>();
      for (const item of sale.items || []) {
        restoreMap.set(
          item.product_id,
          (restoreMap.get(item.product_id) || 0) + item.quantity,
        );
      }

      const movements: StockMovementRow[] = [];
      const nextProducts = demoProducts.map((product) => {
        const addQty = restoreMap.get(product.id);
        if (!addQty) return product;
        const before = product.stock;
        const after = before + addQty;
        movements.push({
          id: uid("stm"),
          product_id: product.id,
          product_name: product.name,
          type: "pos_void",
          quantity_change: addQty,
          stock_before: before,
          stock_after: after,
          reference_id: sale.id,
          reference_number: sale.sale_number,
          notes: `Void transaksi ${sale.sale_number}${reason ? `: ${reason}` : ""}`,
          created_by: voidedBy,
          created_at: nowIso,
        });
        return { ...product, stock: after };
      });

      setDemoProducts(nextProducts);
      writeJSON(KEYS.demoProducts, nextProducts);

      setPosSales((prev) => {
        const next = prev.map((item) =>
          item.id === saleId
            ? {
                ...item,
                status: "void" as const,
                void_reason: reason || null,
                voided_at: nowIso,
                voided_by: voidedBy,
              }
            : item,
        );
        writeJSON(KEYS.posSales, next);
        return next;
      });

      if (movements.length > 0) {
        setStockMovements((prev) => {
          const next = [...movements, ...prev];
          writeJSON(KEYS.stockMovements, next);
          return next;
        });
      }

      return { ok: true };
    },
    [posSales, demoProducts],
  );

  const openPosShiftDemo = useCallback(
    async (input: {
      cashierId: string;
      cashierName: string;
      openingCash: number;
    }): Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }> => {
      const existing = posShifts.find(
        (shift) => shift.status === "open" && shift.cashier_id === input.cashierId,
      );
      if (existing) {
        return { ok: false, error: "Masih ada shift terbuka untuk kasir ini.", shift: existing };
      }
      const nowIso = new Date().toISOString();
      const stamp = nowIso.slice(0, 10).replace(/-/g, "");
      const shift: PosShiftRow = {
        id: uid("shift"),
        shift_number: `SHIFT-${stamp}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        cashier_id: input.cashierId,
        cashier_name: input.cashierName,
        opening_cash: Math.max(0, input.openingCash),
        closing_cash: null,
        expected_cash: null,
        difference: null,
        cash_sales: 0,
        transfer_sales: 0,
        qris_sales: 0,
        petty_cash_in: 0,
        petty_cash_out: 0,
        status: "open",
        notes: null,
        opened_at: nowIso,
        closed_at: null,
      };
      setPosShifts((prev) => {
        const next = [shift, ...prev];
        writeJSON(KEYS.posShifts, next);
        return next;
      });
      return { ok: true, shift };
    },
    [posShifts],
  );

  const addShiftCashMovementDemo = useCallback(
    async (input: {
      shiftId: string;
      cashierId: string;
      type: "in" | "out";
      amount: number;
      notes?: string;
    }): Promise<{
      ok: boolean;
      error?: string;
      movement?: PosShiftCashMovementRow;
    }> => {
      const movement: PosShiftCashMovementRow = {
        id: uid("pcm"),
        shift_id: input.shiftId,
        cashier_id: input.cashierId,
        type: input.type,
        amount: Math.max(0, input.amount),
        notes: input.notes?.trim() || null,
        created_at: new Date().toISOString(),
      };
      setShiftCashMovements((prev) => {
        const next = [...prev, movement];
        writeJSON(KEYS.posShiftMovements, next);
        return next;
      });
      return { ok: true, movement };
    },
    [],
  );

  const closePosShiftDemo = useCallback(
    async (input: {
      shiftId: string;
      closingCash: number;
      notes?: string;
    }): Promise<{ ok: boolean; error?: string; shift?: PosShiftRow }> => {
      const shift = posShifts.find((item) => item.id === input.shiftId);
      if (!shift) return { ok: false, error: "Shift kasir tidak ditemukan." };
      if (shift.status !== "open") {
        return { ok: false, error: "Shift kasir sudah ditutup." };
      }

      const openedAt = new Date(shift.opened_at).getTime();
      const relevantSales = posSales.filter(
        (sale) =>
          sale.status !== "void" &&
          (sale.shift_id === shift.id ||
            (!sale.shift_id &&
              sale.cashier_id === shift.cashier_id &&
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

      const movements = shiftCashMovements.filter(
        (movement) => movement.shift_id === shift.id,
      );
      const pettyCashIn = movements
        .filter((movement) => movement.type === "in")
        .reduce((sum, movement) => sum + movement.amount, 0);
      const pettyCashOut = movements
        .filter((movement) => movement.type === "out")
        .reduce((sum, movement) => sum + movement.amount, 0);

      const expectedCash = shift.opening_cash + cashSales + pettyCashIn - pettyCashOut;
      const closingCash = Math.max(0, input.closingCash);
      const difference = closingCash - expectedCash;
      const updated: PosShiftRow = {
        ...shift,
        closing_cash: closingCash,
        expected_cash: expectedCash,
        difference,
        cash_sales: cashSales,
        transfer_sales: transferSales,
        qris_sales: qrisSales,
        petty_cash_in: pettyCashIn,
        petty_cash_out: pettyCashOut,
        status: "closed",
        notes: input.notes?.trim() || null,
        closed_at: new Date().toISOString(),
      };

      setPosShifts((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        writeJSON(KEYS.posShifts, next);
        return next;
      });
      return { ok: true, shift: updated };
    },
    [posShifts, posSales, shiftCashMovements],
  );

  const value: AppContextValue = {
    ready,
    users,
    customers,
    products: demoProducts,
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
    currentCustomer: linkedCustomer,
    addOrder,
    settings,
    updateSettings,
    demoCategories,
    createDemoCategory,
    createDemoProduct,
    updateDemoProduct,
    updateDemoProductStock,
    posSales,
    posShifts,
    shiftCashMovements,
    stockMovements,
    checkoutPosDemo,
    voidPosSaleDemo,
    openPosShiftDemo,
    closePosShiftDemo,
    addShiftCashMovementDemo,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppProvider");
  return ctx;
}
