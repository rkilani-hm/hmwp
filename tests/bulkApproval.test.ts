import { describe, expect, test } from "bun:test";
import { authForPermit } from "../src/utils/bulkApproval";

describe("credentials for each permit in a bulk approval", () => {
  test("a password is reused for every permit", () => {
    const auth = { authMethod: "password", password: "fixture" } as const;
    expect(authForPermit(auth, "a")).toEqual(auth);
  });

  test("a fingerprint check uses that permit's own challenge", () => {
    const assertion = { id: "device" };
    const auth = {
      authMethod: "webauthn",
      webauthn: { challengeId: "", challengeIds: { a: "challenge-a", b: "challenge-b" }, assertion },
    } as const;
    expect(authForPermit(auth, "b")).toEqual({
      authMethod: "webauthn",
      webauthn: { challengeId: "challenge-b", assertion },
    });
    expect(() => authForPermit(auth, "c")).toThrow("not covered");
  });
});
