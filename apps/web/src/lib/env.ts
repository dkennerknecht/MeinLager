const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const configuredApiPort = process.env.NEXT_PUBLIC_API_PORT ?? "8000";
const sameOriginSentinel = "same-origin";

function isLocalhost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname === "::1";
}

export function getApiBaseUrl() {
  if (configuredApiBaseUrl === sameOriginSentinel) {
    if (typeof window !== "undefined") {
      return window.location.origin;
    }
    return `http://localhost:${configuredApiPort}`;
  }

  if (typeof window === "undefined") {
    return configuredApiBaseUrl;
  }

  try {
    const configuredUrl = new URL(configuredApiBaseUrl);
    if (isLocalhost(configuredUrl.hostname) && !isLocalhost(window.location.hostname)) {
      // Behind a reverse proxy we want same-origin API calls over the current host/port.
      return window.location.origin.replace(/\/$/, "");
    }
  } catch {
    return configuredApiBaseUrl;
  }

  return configuredApiBaseUrl;
}

export function getApiUrl(path: string) {
  return new URL(path, getApiBaseUrl()).toString();
}

export const env = {
  apiBaseUrl: configuredApiBaseUrl,
  apiPort: configuredApiPort
};
