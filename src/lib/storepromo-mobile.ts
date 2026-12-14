import { Capacitor } from "@capacitor/core";
import { storepromoClient } from "./storepromo";

const scheme = "com.storepromo.app";
const callbackHost = "auth";
const pendingKey = "storepromo:mobile-google-login";
const paths = ["/conta", "/vender", "/admin"] as const;
type AuthPath = (typeof paths)[number];

export const isNativeStorePromo = () => Capacitor.isNativePlatform();

let listenerReady: Promise<void> | undefined;

function initializeLogin() {
  listenerReady ??= import("@capacitor/app").then(async ({ App }) => {
    await App.addListener("appUrlOpen", ({ url }) => void handleReturn(url));
    const launch = await App.getLaunchUrl();
    if (launch) void handleReturn(launch.url);
  });
  return listenerReady;
}

async function handleReturn(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (url.protocol !== scheme + ":" || url.hostname !== callbackHost) return;
  if (url.pathname === "/conta" && url.searchParams.get("pagamento") === "retorno") {
    // O link só navega. A confirmação vem da consulta autenticada dos pedidos.
    const { Browser } = await import("@capacitor/browser");
    await Browser.close().catch(() => {});
    window.location.replace("/conta#pedidos");
    return;
  }
  const emailAction = url.searchParams.get("email");
  if (url.pathname === "/conta" && (emailAction === "confirmar" || emailAction === "recuperar")) {
    const pendingEmailKey = "storepromo:mobile-email-" + emailAction;
    if (localStorage.getItem(pendingEmailKey) !== "pending") return;
    localStorage.removeItem(pendingEmailKey);
    window.location.replace(url.pathname + url.search + url.hash);
    return;
  }
  if (!paths.some((path) => path === url.pathname) ||
      localStorage.getItem(pendingKey) !== url.pathname) return;

  // A callback can arrive from both getLaunchUrl and appUrlOpen.
  localStorage.removeItem(pendingKey);
  const code = url.searchParams.get("code");
  let success = false;
  try {
    if (code) {
      const { error } = await storepromoClient().auth.exchangeCodeForSession(code);
      success = !error;
    }
  } catch {
    // The existing login screen reports failed or cancelled authentication.
  }
  const { Browser } = await import("@capacitor/browser");
  await Browser.close().catch(() => {});
  window.location.replace(success ? url.pathname : url.pathname + "?error=google");
}

export function emailCallbackUrl(path: string) {
  if (!isNativeStorePromo()) return new URL(path, window.location.origin).href;
  const callback = new URL(path, scheme + "://" + callbackHost);
  localStorage.setItem("storepromo:mobile-email-" + callback.searchParams.get("email"), "pending");
  return callback.href;
}

export function prepareNativeLogin() {
  if (isNativeStorePromo()) void initializeLogin().catch(() => { listenerReady = undefined; });
}

export async function openNativeGoogle(path: AuthPath, queryParams: Record<string, string>, onClose: () => void) {
  await initializeLogin();
  const { Browser } = await import("@capacitor/browser");
  const redirectTo = scheme + "://" + callbackHost + path;
  const { data, error } = await storepromoClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, queryParams, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new Error("OAuth indisponível.");
  localStorage.setItem(pendingKey, path);
  const subscription = await Browser.addListener("browserFinished", () => {
    void subscription.remove();
    onClose();
  });
  try {
    await Browser.open({ url: data.url });
  } catch (failure) {
    localStorage.removeItem(pendingKey);
    await subscription.remove();
    throw failure;
  }
}

export async function openStorePromoPayment(url: string) {
  if (isNativeStorePromo()) {
    await initializeLogin();
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
  } else {
    window.location.assign(url);
  }
}
