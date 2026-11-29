import { describe, expect, test } from "bun:test";
import { isActiveInput, isPwaPreviewHostname, shouldRegisterPwa } from "../src/lib/pwaPolicy";

const productionDefaults = {
  isProduction: true,
  hostname: "hmwp.alhamra.com.kw",
  isIframe: false,
  swDisabled: false,
};

describe("PWA registration policy", () => {
  test("allows the published custom domain", () => {
    expect(shouldRegisterPwa(productionDefaults)).toBe(true);
  });

  test("allows the published Lovable domain", () => {
    expect(shouldRegisterPwa({ ...productionDefaults, hostname: "hmwp.lovable.app" })).toBe(true);
  });

  test("blocks development, iframes, and the kill switch", () => {
    expect(shouldRegisterPwa({ ...productionDefaults, isProduction: false })).toBe(false);
    expect(shouldRegisterPwa({ ...productionDefaults, isIframe: true })).toBe(false);
    expect(shouldRegisterPwa({ ...productionDefaults, swDisabled: true })).toBe(false);
  });

  test("blocks main, draft, commit, and project development previews", () => {
    const previewHosts = [
      "id-preview--c26736b9-f5a5-487d-8063-6fe4577c1b70.lovable.app",
      "preview-abc123--c26736b9-f5a5-487d-8063-6fe4577c1b70.lovable.app",
      "id-preview-42--c26736b9-f5a5-487d-8063-6fe4577c1b70.lovable.app",
      "project--c26736b9-f5a5-487d-8063-6fe4577c1b70-dev.lovable.app",
      "preview--example.gpt-eng.com",
      "preview--example.gptengineer.run",
      "example.lovableproject.com",
      "example.lovableproject-dev.com",
      "example.beta.lovable.dev",
    ];

    for (const hostname of previewHosts) {
      expect(isPwaPreviewHostname(hostname)).toBe(true);
      expect(shouldRegisterPwa({ ...productionDefaults, hostname })).toBe(false);
    }
  });

  test("does not block a custom domain with a preview-looking label", () => {
    expect(isPwaPreviewHostname("preview-v2--shop.example.com")).toBe(false);
  });
});

describe("input-safe updates", () => {
  test("defers for form fields and editable content", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(isActiveInput({ tagName, isContentEditable: false })).toBe(true);
    }
    expect(isActiveInput({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  test("does not defer for ordinary page elements", () => {
    expect(isActiveInput({ tagName: "BUTTON", isContentEditable: false })).toBe(false);
    expect(isActiveInput(null)).toBe(false);
  });
});
