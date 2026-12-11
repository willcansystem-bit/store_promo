import type { User } from "@supabase/supabase-js";

export type RememberedAccount = { email: string; name: string };
const key = "storepromo:remembered-google-accounts";

function isAccount(value: unknown): value is RememberedAccount {
  return typeof value === "object" && value !== null &&
    "email" in value && typeof value.email === "string" &&
    value.email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(value.email) &&
    "name" in value && typeof value.name === "string" && value.name.length <= 100;
}

export function googleAccountForUser(user: User): RememberedAccount | null {
  const google = user.identities?.find((identity) => identity.provider === "google")?.identity_data;
  const email = google?.["email"] ?? (user.app_metadata?.provider === "google" ? user.email : undefined);
  const name = google?.["full_name"] ?? google?.["name"] ?? user.user_metadata?.["full_name"] ?? user.user_metadata?.["name"];
  const account = {
    email: typeof email === "string" ? email.trim().toLowerCase() : "",
    name: typeof name === "string" ? name.trim().slice(0, 100) : "",
  };
  return isAccount(account) ? account : null;
}

export function readRememberedAccounts(): RememberedAccount[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter(isAccount).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function updateRememberedAccounts(account: RememberedAccount, remember: boolean) {
  const others = readRememberedAccounts().filter(({ email }) => email !== account.email);
  const accounts = remember ? [account, ...others].slice(0, 5) : others;
  if (accounts.length) window.localStorage.setItem(key, JSON.stringify(accounts));
  else window.localStorage.removeItem(key);
  return accounts;
}
