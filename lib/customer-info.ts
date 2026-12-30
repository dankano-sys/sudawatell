/**
 * Remembers the customer's checkout details so they never have to re-type
 * them on the next order.
 *
 * Three prefill sources, best value wins per field:
 *   1. The last order this logged-in user placed (Supabase `orders` table)
 *   2. The account profile (Supabase auth user_metadata, updated on checkout)
 *   3. Whatever was saved locally in this browser
 */

export type CustomerInfo = {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
};

export const EMPTY_CUSTOMER: CustomerInfo = {
  name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  zip: "",
  country: "Nigeria",
};

const KEY = "sudatell-customer-info-v1";

export function loadCustomerInfo(): CustomerInfo {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_CUSTOMER };
    const parsed = JSON.parse(raw);
    return { ...EMPTY_CUSTOMER, ...(typeof parsed === "object" && parsed ? parsed : {}) };
  } catch {
    return { ...EMPTY_CUSTOMER };
  }
}

export function saveCustomerInfo(info: Partial<CustomerInfo>): void {
  try {
    const merged = { ...loadCustomerInfo(), ...info };
    localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // storage unavailable — prefill silently skipped next time
  }
}

type MetadataUser = {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
};

/** Profile fields saved on the auth user (written at checkout success). */
export function infoFromUser(user: MetadataUser): Partial<CustomerInfo> {
  const meta = user.user_metadata ?? {};
  const pick = (key: string) => (typeof meta[key] === "string" ? (meta[key] as string) : "");
  const info: Partial<CustomerInfo> = {};
  if (user.email) info.email = user.email;
  const name = pick("full_name");
  if (name) info.name = name;
  const phone = pick("phone");
  if (phone) info.phone = phone;
  const address = pick("address");
  if (address) info.address = address;
  const city = pick("city");
  if (city) info.city = city;
  const state = pick("state");
  if (state) info.state = state;
  const zip = pick("zip");
  if (zip) info.zip = zip;
  const country = pick("country");
  if (country) info.country = country;
  return info;
}

type LastOrderRow = {
  customer_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string | null;
};

/** Latest order row → shipping details (address etc. update more often than the profile). */
export function infoFromLastOrder(row: LastOrderRow): Partial<CustomerInfo> {
  const info: Partial<CustomerInfo> = {};
  if (row.customer_name) info.name = row.customer_name;
  if (row.email) info.email = row.email;
  if (row.phone) info.phone = row.phone;
  if (row.address) info.address = row.address;
  if (row.city) info.city = row.city;
  if (row.state) info.state = row.state;
  if (row.zip) info.zip = row.zip;
  if (row.country) info.country = row.country;
  return info;
}

/** Merge prefill sources without wiping fields the customer may still edit. */
export function mergeInfo(base: CustomerInfo, extra: Partial<CustomerInfo>): CustomerInfo {
  const out = { ...base };
  for (const [key, value] of Object.entries(extra) as [keyof CustomerInfo, string][]) {
    if (value) out[key] = value;
  }
  return out;
}
