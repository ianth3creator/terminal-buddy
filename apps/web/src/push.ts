import { fromB64Url, type PushSubscriptionJSON } from "@terminal-buddy/protocol";

/** Push needs a secure page (the relay's https, or a tunnel), a service worker and the Push API. */
export function pushSupported(): boolean {
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Register the service worker early: it's also what makes the app installable. */
export function registerServiceWorker() {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* not fatal: the app works without it */
  });
}

const DEVICE_KEY = "tb:push-on";
export function pushOnThisPhone(): boolean {
  try {
    return localStorage.getItem(DEVICE_KEY) === "1" && Notification.permission === "granted";
  } catch {
    return false;
  }
}

/** Ask permission and subscribe. Throws with a readable message when it can't. */
export async function subscribePush(vapidKey: string): Promise<PushSubscriptionJSON> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser settings.");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64Url(vapidKey) as Uint8Array<ArrayBuffer> }));
  const json = sub.toJSON() as PushSubscriptionJSON;
  try {
    localStorage.setItem(DEVICE_KEY, "1");
  } catch {
    /* ignore */
  }
  return json;
}
