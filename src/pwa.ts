import { registerSW } from "virtual:pwa-register";
import { toast } from "sonner";
import { isActiveInput, shouldRegisterPwa } from "@/lib/pwaPolicy";

const UPDATE_INTERVAL_MS = 60_000;
const UPDATE_RELOAD_EVENT = "pwa:update-reload";
const APP_WORKER_PATHS = ["/sw.js", "/push-sw.js"];

function workerMatchesPath(worker: ServiceWorker | null, path: string): boolean {
  return worker?.scriptURL === new URL(path, window.location.origin).href;
}

async function unregisterAppWorkers(): Promise<void> {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const staleRegistrations = registrations.filter((registration) =>
      [registration.active, registration.waiting, registration.installing].some(
        (worker) => APP_WORKER_PATHS.some((path) => workerMatchesPath(worker, path)),
      ),
    );

    await Promise.allSettled(staleRegistrations.map((registration) => registration.unregister()));
  } catch (error) {
    console.warn("Unable to clean up app service workers", error);
  }
}

function initializePwa(): void {
  if (!("serviceWorker" in navigator)) return;

  const registrationAllowed = shouldRegisterPwa({
    isProduction: import.meta.env.PROD,
    hostname: window.location.hostname,
    isIframe: window.self !== window.top,
    swDisabled: new URLSearchParams(window.location.search).get("sw") === "off",
  });

  if (!registrationAllowed) {
    void unregisterAppWorkers();
    return;
  }

  let registration: ServiceWorkerRegistration | undefined;
  let reloadStarted = false;
  let deferredReload = false;

  const checkForUpdate = () => {
    if (!registration || reloadStarted) return;
    void registration.update().catch(() => {
      // A failed update check is retried on the next interval or tab focus.
    });
  };

  const reloadNow = () => {
    if (reloadStarted) return;
    reloadStarted = true;
    window.location.reload();
  };

  const requestReload = () => {
    if (reloadStarted || deferredReload) return;

    if (isActiveInput(document.activeElement)) {
      deferredReload = true;
      toast("A new version is available — Reload", {
        id: "pwa-update-available",
        duration: Infinity,
        action: {
          label: "Reload",
          onClick: reloadNow,
        },
      });
      return;
    }

    reloadNow();
  };

  // vite-plugin-pwa emits this event instead of reloading directly, allowing
  // both its autoUpdate path and controllerchange to use the same guard.
  window.addEventListener(UPDATE_RELOAD_EVENT, requestReload);
  navigator.serviceWorker.addEventListener("controllerchange", requestReload);

  document.addEventListener("visibilitychange", () => {
    if (deferredReload) {
      reloadNow();
      return;
    }

    if (document.visibilityState === "visible") {
      checkForUpdate();
    }
  });

  window.addEventListener("focus", () => {
    if (deferredReload) reloadNow();
  });

  window.setInterval(checkForUpdate, UPDATE_INTERVAL_MS);

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registeredWorker) {
      registration = registeredWorker;
      checkForUpdate();
    },
    onRegisterError(error) {
      console.error("PWA registration failed", error);
    },
  });
}

initializePwa();
