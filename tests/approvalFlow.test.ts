import { describe, expect, test } from "bun:test";
import { resolveActingRole } from "../src/utils/approvalRole";
import { parseEdgeFunctionError, readEdgeFunctionErrorBody } from "../src/utils/edgeFunctionErrors";

const HEAD_CR = "head_of_client_relations_&_leasing_support";
const FIT_OUT = "head_of_fit_out_unit";

describe("whose turn it is", () => {
  test("the approver can act while their step is active", () => {
    expect(resolveActingRole([HEAD_CR], [HEAD_CR], HEAD_CR)).toBe(HEAD_CR);
  });

  test("a stale action role does not keep Approve available after the step moved on", () => {
    expect(resolveActingRole([FIT_OUT], [HEAD_CR], HEAD_CR)).toBeNull();
  });

  test("a forwarded user can act on a step whose role they do not hold", () => {
    expect(resolveActingRole([FIT_OUT], ["it"], FIT_OUT)).toBe(FIT_OUT);
  });

  test("nobody can act on a finished permit", () => {
    expect(resolveActingRole([], [HEAD_CR], HEAD_CR)).toBeNull();
  });
});

// Same shape supabase-js returns for a non-2xx response: data is null and the
// Response is on error.context.
const httpError = (body: string, status: number) =>
  Object.assign(new Error("Edge Function returned a non-2xx status code"), {
    context: new Response(body, { status }),
  });
const shownMessage = async (error: Error) =>
  parseEdgeFunctionError(error, await readEdgeFunctionErrorBody(error));

describe("approval error messages", () => {
  test("shows the server's own reason", async () => {
    const reason = "This permit is not currently awaiting your approval step.";
    expect(await shownMessage(httpError(JSON.stringify({ error: reason }), 403))).toBe(reason);
  });

  test("a wrong password is reported as a wrong password", async () => {
    expect(await shownMessage(httpError('{"error":"Invalid password."}', 401))).toContain("password");
  });

  test("rate limiting says how long to wait", async () => {
    expect(await shownMessage(httpError('{"error":"Rate limit exceeded","retryAfter":130}', 429)))
      .toContain("3 minutes");
  });

  test("falls back to a generic message when the body is not JSON", async () => {
    expect(await shownMessage(httpError("<html>", 502))).toContain("server encountered an issue");
  });
});
