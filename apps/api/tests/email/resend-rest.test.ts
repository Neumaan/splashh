/**
 * Behaviours under test — plain Resend REST transport (D155, D193, D198, D202c):
 *
 * - Sends plain-text email via `safeFetch.post` to `${RESEND_API_BASE_URL}/emails`
 *   with `Bearer ${RESEND_API_KEY}` and `from: site.supportEmail`.
 * - Returns `{ sent: false }` and logs a warning without throwing when Resend
 *   env vars are absent.
 */
import { describe, expect, it, vi } from "vitest";

import { sendPlainEmail } from "../../src/email/resend-rest";

describe("sendPlainEmail", () => {
  it("returns false and warns when Resend env is unconfigured", async () => {
    const warn = vi.fn();
    const sent = await sendPlainEmail(
      { to: "asha@example.com", subject: "Notice", text: "Changed" },
      {},
      { warn },
    );
    expect(sent).toBe(false);
    expect(warn).toHaveBeenCalledWith({ event: "email.resend.unconfigured" });
  });

  it("posts the exact Resend JSON payload through the injected sender", async () => {
    const post = vi.fn().mockResolvedValue({ ok: true });
    const sent = await sendPlainEmail(
      {
        to: "asha@example.com",
        subject: "Password changed",
        text: "Your password was updated.",
      },
      {
        RESEND_API_BASE_URL: "https://resend.test",
        RESEND_API_KEY: "re_test_key",
      },
      undefined,
      post,
    );
    expect(sent).toBe(true);
    expect(post).toHaveBeenCalledWith("https://resend.test/emails", {
      headers: { authorization: "Bearer re_test_key" },
      json: {
        from: "support@splashh.me",
        to: ["asha@example.com"],
        subject: "Password changed",
        text: "Your password was updated.",
      },
    });
  });
});
