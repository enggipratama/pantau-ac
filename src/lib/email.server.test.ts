import assert from "node:assert/strict";
import test from "node:test";
import { resetEmail, passwordNoticeEmail } from "./email.server.ts";

test("reset email keeps the logo aspect ratio in a light frame", () => {
  const mail = resetEmail(
    { name: "Monitoring Komponen Ac", accent: "#1b4f5c", footer: "PT Mektek", logo: "/api/brand/logo?v=abc" },
    "https://example.test/reset-password?token=CONTOH",
  );
  assert.match(mail.subject, /^Atur ulang kata sandi Monitoring Komponen Ac \[[0-9A-F-]{12}\]$/);
  assert.match(mail.html, /src="https:\/\/example\.test\/api\/brand\/logo\?v=abc"/);
  assert.match(mail.html, /object-fit:\s*contain/);
  assert.match(mail.html, /width:\s*auto/);
  assert.match(mail.html, /max-width:\s*160px/);
  assert.match(mail.html, /background:\s*#ffffff/);
  assert.doesNotMatch(mail.html, /width="36"\s+height="36"/);
  assert.match(mail.html, /PT Mektek/);
});

const brand = { name: "Monitoring Komponen Ac", accent: "#1b4f5c", footer: "PT Mektek", logo: null };
test("reset email references are distinct and reset link remains valid in the template", () => {
  const url = "https://example.test/reset-password?token=CONTOH";
  const a = resetEmail(brand, url);
  const b = resetEmail(brand, url);
  assert.notEqual(a.subject, b.subject);
  assert.ok(a.text.includes(url));
  assert.ok(a.html.includes(url));
  assert.match(a.text, /30 menit/);
});
test("account creation and password change notices describe the actual activity without credentials", () => {
  const date = new Date("2026-12-05T12:00:00Z");
  const cases = [
    ["created", "Akun baru dibuat oleh Superadmin", "Akun berhasil dibuat"],
    ["admin", "Reset oleh Superadmin", "Kata sandi berhasil diubah"],
    ["reset", "Reset melalui email", "Kata sandi berhasil diubah"],
    ["self", "Perubahan kata sandi sendiri", "Kata sandi berhasil diubah"],
  ] as const;
  for (const [activity, label, title] of cases) {
    const mail = passwordNoticeEmail(brand, activity, "https://example.test", date);
    assert.ok(mail.text.includes(label));
    assert.ok(mail.html.includes(title));
    assert.match(mail.text, /WITA/);
    assert.doesNotMatch(mail.text, /token=|https:\/\/.*reset-password/);
    assert.doesNotMatch(mail.html, /token=|href="[^"]*reset-password/);
    if (activity === "created" || activity === "admin") assert.match(mail.text, /kata sandi sementara secara aman/);
  }
});
