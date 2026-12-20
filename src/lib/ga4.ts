type Ga4Window = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: `ga-disable-${string}`]: boolean | undefined;
};

let consentGranted = false;
let loadedForId: string | null = null;

export function getGa4MeasurementId() {
  const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
  return id && /^G-[A-Z0-9]+$/i.test(id) ? id : "";
}

function getGaWindow() {
  return typeof window !== "undefined" ? (window as unknown as Ga4Window) : null;
}

function ensureGtag() {
  const gaWindow = getGaWindow();
  if (!gaWindow) return null;
  if (!gaWindow.dataLayer) gaWindow.dataLayer = [];
  if (!gaWindow.gtag) {
    gaWindow.gtag = (...args: unknown[]) => {
      gaWindow.dataLayer?.push(args);
    };
  }
  return gaWindow.gtag;
}

function clearGaCookies() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const names = document.cookie
    .split(";")
    .map((part) => part.trim().split("=")[0])
    .filter((name) => name === "_ga" || name.startsWith("_ga_") || name.startsWith("_gid"));
  const domains = [undefined, window.location.hostname, `.${window.location.hostname}`];
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ""}`;
    }
  }
}

function initializeGa4() {
  const id = getGa4MeasurementId();
  const gaWindow = getGaWindow();
  const gtag = ensureGtag();
  if (!id || !gaWindow || !gtag) return null;
  if (loadedForId !== id) {
    gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    gtag("js", new Date());
    gtag("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    if (!document.querySelector(`script[data-ga4="${id}"]`)) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      script.dataset.ga4 = id;
      document.head.appendChild(script);
    }
    loadedForId = id;
  }
  gaWindow[`ga-disable-${id}`] = false;
  gtag("consent", "update", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  return gtag;
}

export function setGa4Consent(granted: boolean) {
  consentGranted = granted;
  const id = getGa4MeasurementId();
  const gaWindow = getGaWindow();
  if (!id || !gaWindow) return;
  if (!granted) {
    if (loadedForId === id) {
      gaWindow[`ga-disable-${id}`] = true;
      const gtag = ensureGtag();
      gtag?.("consent", "update", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
      clearGaCookies();
    }
    return;
  }
  initializeGa4();
}

export function trackGa4Event(name: string, params: Record<string, unknown> = {}) {
  if (!consentGranted) return;
  const gtag = initializeGa4();
  if (!gtag || typeof window === "undefined") return;
  gtag("event", name, {
    ...params,
    page_location: window.location.href,
    page_path: `${window.location.pathname}${window.location.search}`,
    page_title: document.title,
  });
}
