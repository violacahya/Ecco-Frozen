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
  DEFAULT_SETTINGS,
  SEED_ACTIVITIES,
  SEED_CUSTOMERS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_TICKETS,
  SEED_USERS,
} from "./seed";
import type {
  ActivityType,
  Customer,
  CustomerActivity,
  CustomerInput,
  CustomerOrder,
  CustomerStatus,
  FrozenProduct,
  OrderItem,
  OrderStatus,
  Session,
  StoreSettings,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  User,
  UserInput,
} from "./types";
import { uid } from "./utils";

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
  settings: "ecco_settings_v1",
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
  settings: StoreSettings;
  updateSettings: (patch: Partial<StoreSettings>) => void;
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
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [dbProducts, setDbProducts] = useState<ProductWithInventory[]>([]);
  const [dbCategories, setDbCategories] = useState<CategoryRow[]>([]);
  const [dbOrders, setDbOrders] = useState<OrderWithItems[]>([]);

  const refreshDbProducts = useCallback(async () => {
    try {
      const prods = await getProducts(true);
      setDbProducts(prods);
    } catch (e) {
      console.warn("Error refreshing products:", e);
    }
  }, []);

  const refreshDbCategories = useCallback(async () => {
    try {
      const cats = await getCategories();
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
    refreshDbProducts();
    refreshDbCategories();
    refreshDbOrders();
  }, [refreshDbProducts, refreshDbCategories, refreshDbOrders]);

  useEffect(() => {
    const storedCart = readJSON<CartItem[]>(KEYS.cart, []);
    setCart(storedCart);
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
    const nextSettings: StoreSettings = {
      ...DEFAULT_SETTINGS,
      ...(storedSettings ?? {}),
      bankAccounts:
        storedSettings?.bankAccounts && storedSettings.bankAccounts.length > 0
          ? storedSettings.bankAccounts
          : DEFAULT_SETTINGS.bankAccounts,
    };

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

    if (!storedUsers) writeJSON(KEYS.users, nextUsers);
    if (!storedCustomers) writeJSON(KEYS.customers, nextCustomers);
    if (!storedOrders) writeJSON(KEYS.orders, nextOrders);
    if (!storedActivities) writeJSON(KEYS.activities, nextActivities);
    if (!storedTickets) writeJSON(KEYS.tickets, nextTickets);
    if (!storedSettings) writeJSON(KEYS.settings, nextSettings);

    setUsers(nextUsers);
    setCustomers(nextCustomers);
    setOrders(nextOrders);
    setActivities(nextActivities);
    setTickets(nextTickets);
    setSettings(nextSettings);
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
    setSettings(DEFAULT_SETTINGS);
    writeJSON(KEYS.settings, DEFAULT_SETTINGS);
    window.localStorage.removeItem(KEYS.session);
    setCurrentUserId(null);
  }, [persistUsers, persistCustomers, persistOrders, persistActivities, persistTickets, persistCart]);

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
    settings,
    updateSettings,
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
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppProvider");
  return ctx;
}
