const ALLOWED_HOSTS = [
  '.googleapis.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.services.mozilla.com',
] as const;

/** Only documented HTTPS Web Push services may become outbound request targets. */
export function isAllowedPushEndpoint(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return false;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (url.port !== '' && url.port !== '443') return false;
    const host = url.hostname.toLowerCase();
    return ALLOWED_HOSTS.some(suffix => host.endsWith(suffix) && host.length > suffix.length);
  } catch {
    return false;
  }
}
