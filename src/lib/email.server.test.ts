import assert from "node:assert/strict";
import test from "node:test";
import { resetEmail } from "./email.server.ts";

test("reset email keeps the logo aspect ratio in a light frame", () => {
  const mail = resetEmail(
    { name: "Monitoring Komponen Ac", accent: "#1b4f5c", footer: "PT Mektek", logo: "/api/brand/logo?v=abc" },
    "https://example.test/reset-password?token=CONTOH",
  );
  assert.equal(mail.subject, "Atur ulang kata sandi Monitoring Komponen Ac");
  assert.match(mail.html, /src="https:\/\/example\.test\/api\/brand\/logo\?v=abc"/);
  assert.match(mail.html, /object-fit:\s*contain/);
  assert.match(mail.html, /width:\s*auto/);
  assert.match(mail.html, /max-width:\s*160px/);
  assert.match(mail.html, /background:\s*#ffffff/);
  assert.doesNotMatch(mail.html, /width="36"\s+height="36"/);
  assert.match(mail.html, /PT Mektek/);
});
