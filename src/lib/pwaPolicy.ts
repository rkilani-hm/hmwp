const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const PREVIEW_HOST_SUFFIXES = [
  "lovableproject.com",
  "lovableproject-dev.com",
  "beta.lovable.dev",
] as const;
const PROJECT_DEV_LABEL = "project--c26736b9-f5a5-487d-8063-6fe4577c1b70-dev";
const LOVABLE_HOST_SUFFIXES = ["lovable.app", "gpt-eng.com", "gptengineer.run"] as const;

function matchesHostnameOrSuffix(hostname: string, suffix: string): boolean {
  return hostname === suffix || hostname.endsWith(`.${suffix}`);
}

export function isPwaPreviewHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  const firstLabel = normalized.split(".")[0];

  if (PREVIEW_HOST_SUFFIXES.some((suffix) => matchesHostnameOrSuffix(normalized, suffix))) {
    return true;
  }

  if (
    normalized ===
    "id-preview--c26736b9-f5a5-487d-8063-6fe4577c1b70.lovable.app"
  ) {
    return true;
  }

  return LOVABLE_HOST_SUFFIXES.some(
    (suffix) =>
      matchesHostnameOrSuffix(normalized, suffix) &&
      (PREVIEW_LABEL.test(firstLabel) || firstLabel === PROJECT_DEV_LABEL),
  );
}

export function shouldRegisterPwa(options: {
  isProduction: boolean;
  hostname: string;
  isIframe: boolean;
  swDisabled: boolean;
}): boolean {
  return (
    options.isProduction &&
    !options.isIframe &&
    !options.swDisabled &&
    !isPwaPreviewHostname(options.hostname)
  );
}

export function isActiveInput(
  element: { tagName: string; isContentEditable?: boolean } | null,
): boolean {
  if (!element) return false;

  return (
    ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName) ||
    element.isContentEditable === true
  );
}
