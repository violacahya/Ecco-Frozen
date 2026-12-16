/**
 * Sumber kebenaran tunggal untuk identitas bisnis Ecco Frozen Food.
 * Dipakai di halaman publik, katalog, checkout, portal, dan pengaturan aplikasi.
 */
export const BUSINESS = {
  brandName: "Ecco Frozen Food",
  shortName: "Ecco Frozen",
  tagline: "Distributor Frozen Food",
  addressLine: "Jl. Kalisari Baru 1075",
  city: "Kota Semarang, Jawa Tengah",
  address: "Jl. Kalisari Baru 1075, Kota Semarang, Jawa Tengah",
  hours: "Setiap Hari, 08.00–19.00 WIB",
  whatsapp: "6281225102117",
  whatsappDisplay: "0812-2510-2117",
  phone: "081326424439",
  phoneIntl: "+6281326424439",
  shippingArea: "Khusus Kota Semarang",
  shippingMethod: "GoSend Instant",
  bank: {
    name: "BCA",
    account: "7830286441",
    holder: "Sri Hastuti",
  },
} as const;

export const WHATSAPP_URL = `https://wa.me/${BUSINESS.whatsapp}`;

export function whatsappUrl(message?: string): string {
  if (!message) return WHATSAPP_URL;
  return `${WHATSAPP_URL}?text=${encodeURIComponent(message)}`;
}

export const PHONE_URL = `tel:${BUSINESS.phoneIntl}`;
