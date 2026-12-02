import webpush from "web-push";
import { formatDuration } from "./time.js";
import type { Session } from "./session.js";
import { loadState, saveState, type State } from "./state.js";
import { DEFAULT_RELAY } from "./relay.js";

/**
 * Web Push straight from the laptop: when a run ends, notify every subscribed phone.
 * Payloads are encrypted for each phone by the Web Push standard; the relay isn't involved.
 */
export function setupPush(session: Session, state: State) {
  if (!state.vapid) {
    state.vapid = webpush.generateVAPIDKeys();
    saveState(state);
  }
  const { publicKey, privateKey } = state.vapid;
  // The contact URL push services can use to reach the sender. It must be https: or mailto:.
  const subject = DEFAULT_RELAY.startsWith("https://") ? DEFAULT_RELAY : "https://github.com/ianth3creator/terminal-buddy";
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  } catch (err) {
    // Push is a bonus: never let it stop a run.
    console.error(`Notifications are off: ${(err as Error).message}`);
    return;
  }

  const refreshInfo = () => {
    session.pushInfo = { vapidKey: publicKey, subscribed: state.subscriptions.length > 0 };
  };
  refreshInfo();

  session.on("push-subscribe", (sub) => {
    state.subscriptions = loadState().subscriptions;
    if (!state.subscriptions.some((s) => s.endpoint === sub.endpoint)) {
      state.subscriptions.push(sub);
      saveState(state);
    }
    refreshInfo();
    void notify(state, { title: "Notifications are on", body: "Your phone will buzz when a run finishes.", tag: "tb-test" });
  });

  session.on("run-end", (runner, result) => {
    const took = formatDuration(result.endedAt - runner.info.startedAt);
    const title =
      result.status === "passed" ? `✓ ${runner.info.title} passed` : result.status === "failed" ? `✗ ${runner.info.title} failed` : `${runner.info.title} stopped`;
    const body =
      result.status === "failed" && result.explanation ? `${result.explanation.title} · ${took}` : `${runner.info.command} · ${took}`;
    void notify(state, { title, body, tag: `tb-${runner.info.id}` });
  });
}

async function notify(state: State, payload: { title: string; body: string; tag: string }) {
  // Another tb on this laptop may have added or removed a phone since we started.
  state.subscriptions = loadState().subscriptions;
  const data = JSON.stringify(payload);
  const dead: string[] = [];
  await Promise.all(
    state.subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, data, { TTL: 60 * 60, urgency: "high" });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        // 404/410: the phone unsubscribed or the app was removed.
        if (code === 404 || code === 410) dead.push(sub.endpoint);
      }
    }),
  );
  if (dead.length) {
    state.subscriptions = state.subscriptions.filter((s) => !dead.includes(s.endpoint));
    saveState(state);
  }
}
