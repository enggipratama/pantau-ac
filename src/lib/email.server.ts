/**
 * Outgoing email (server-only), used for password reset links and security notifications.
 * Provider: Resend HTTP API, configured by env RESEND_API_KEY + EMAIL_FROM.
 * When either is missing, email reset is OFF: the UI hides it and a super admin
 * resets with a temporary password instead.
 */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendEmail(input: { to: string; subject: string; text: string; html: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) throw new Error("email not configured");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, html: input.html }),
  });
  const result: unknown = await res.json().catch(() => null);
  const data = result && typeof result === "object" ? result as Record<string, unknown> : {};
  if (!res.ok) {
    // Log only recognized provider error codes, never raw messages or request data.
    const knownErrors = new Set([
      "validation_error", "invalid_from_address", "invalid_to_address",
      "missing_required_field", "invalid_parameter", "invalid_api_key",
      "missing_api_key", "restricted_api_key", "invalid_access",
      "not_found", "rate_limit_exceeded", "daily_quota_exceeded",
      "monthly_quota_exceeded", "application_error", "internal_server_error",
    ]);
    const code = typeof data.name === "string" && knownErrors.has(data.name) ? data.name : "unknown";
    const message = typeof data.message === "string" ? data.message.toLowerCase() : "";
    // Classify provider text without logging addresses, tokens or arbitrary content.
    const reason = /only send testing emails|testing email/.test(message) ? "test_recipient_restricted"
      : /domain.*(not verified|not been verified|verify)|verify.*domain/.test(message) ? "sender_domain_unverified"
      : /api key.*(restricted|permission|access)|permission.*send/.test(message) ? "api_key_permission"
      : /from.*(invalid|format)|invalid.*from/.test(message) ? "sender_format_invalid"
      : "see_resend_logs";
    console.error("[Resend] email rejected", { status: res.status, code, reason });
    throw new Error(`email provider error ${res.status} (${code}; ${reason})`);
  }
  const id = typeof data.id === "string" && /^[0-9a-f-]{36}$/i.test(data.id) ? data.id : null;
  console.info("[Resend] email accepted", { id });
}

import { randomUUID } from "node:crypto";
import { DEFAULT_ACCENT, INK, PAGE_BG } from "@/lib/site-rules";

const MUTED = "#586978";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type EmailBrand = { name: string; accent: string | null; footer: string; logo: string | null };

function emailCard(brand: EmailBrand, origin: string | null, subtitle: string, body: string) {
  const color = brand.accent ?? DEFAULT_ACCENT;
  const logo = origin ? new URL(brand.logo ?? "/api/brand/logo", origin).href : null;
  const footer = brand.footer ? `<p style="margin:16px 0 0;font-size:12px;color:${MUTED}">${esc(brand.footer)}</p>` : "";
  return `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"></head><body style="margin:0;background:${PAGE_BG};font-family:Arial,sans-serif;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #dce4e5;border-radius:12px">
<tr><td bgcolor="${esc(color)}" style="background:${esc(color)};color:#ffffff;border-radius:12px 12px 0 0;padding:16px 20px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>${logo ? `<td style="padding-right:12px"><img src="${esc(logo)}" alt="" height="36" style="display:block;height:36px;width:auto;max-width:160px;object-fit:contain;background:#ffffff;border-radius:6px;padding:4px"></td>` : ""}<td style="color:#ffffff;font-size:16px;font-weight:bold">${esc(brand.name)}<br><span style="font-size:12px;font-weight:normal">${esc(subtitle)}</span></td></tr></table></td></tr>
<tr><td style="padding:20px;font-size:14px;line-height:1.5">${body}${footer}</td></tr></table></td></tr></table></body></html>`;
}

function emailReference() {
  return randomUUID().slice(0, 12).toUpperCase();
}

/** Unique subject and visible reference reduce conversation grouping and quote trimming. */
export function resetEmail(brand: EmailBrand, url: string) {
  const reference = emailReference();
  const color = brand.accent ?? DEFAULT_ACCENT;
  const warning = "Abaikan email ini bila Anda tidak memintanya. Kata sandi lama tetap berlaku.";
  return {
    subject: `Atur ulang kata sandi ${brand.name} [${reference}]`,
    text: `${brand.name}\nReferensi: ${reference}\nBuka tautan ini untuk membuat kata sandi baru (berlaku 30 menit):\n${url}\n\n${warning}${brand.footer ? "\n\n" + brand.footer : ""}`,
    html: emailCard(brand, new URL(url).origin, "Keamanan akun", `
<h1 style="margin:0 0 12px;font-size:18px">Atur ulang kata sandi</h1>
<p style="margin:0 0 16px">Ada permintaan membuat kata sandi baru untuk akun Anda. Tautan berlaku 30 menit dan hanya bisa dipakai sekali.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:16px"><tr><td bgcolor="${esc(color)}" style="background:${esc(color)};border-radius:8px"><a href="${esc(url)}" style="display:inline-block;color:#ffffff;text-decoration:none;padding:12px 18px;font-weight:bold">Buat kata sandi baru</a></td></tr></table>
<p style="margin:0 0 12px;font-size:12px;color:${MUTED}">${esc(warning)}</p>
<p style="margin:0;font-size:11px;color:${MUTED}">Referensi: ${reference}</p>`),
  };
}

export type PasswordActivity = "created" | "reset" | "self" | "admin";

/** Pure template for security notices. No password or reset token is accepted. */
export function passwordNoticeEmail(brand: EmailBrand, activity: PasswordActivity, origin: string | null, date = new Date()) {
  const labels: Record<PasswordActivity, string> = {
    created: "Akun baru dibuat oleh Superadmin (kata sandi sementara)",
    admin: "Reset oleh Superadmin (kata sandi sementara)",
    reset: "Reset melalui email",
    self: "Perubahan kata sandi sendiri",
  };
  const label = labels[activity];
  const title = activity === "created" ? "Akun berhasil dibuat" : "Kata sandi berhasil diubah";
  const summary = activity === "created" ? "Akun Anda telah dibuat. Hubungi Superadmin untuk mendapatkan kata sandi sementara secara aman dan ganti saat pertama masuk."
    : activity === "admin" ? "Kata sandi akun Anda telah direset. Hubungi Superadmin untuk mendapatkan kata sandi sementara secara aman dan ganti saat masuk."
    : "Kata sandi akun Anda telah berhasil diperbarui.";
  const time = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Makassar" }).format(date) + " WITA";
  const warning = "Jika Anda tidak mengenali aktivitas ini, segera hubungi Superadmin untuk mengamankan akun Anda.";
  const reference = emailReference();
  return {
    subject: `Notifikasi keamanan ${brand.name}: ${title.toLowerCase()} [${reference}]`,
    text: `${brand.name}\n${summary}\nAktivitas: ${label}\nWaktu: ${time}\nStatus: Berhasil\nReferensi: ${reference}\n\n${warning}\n\nEmail otomatis dari sistem.`,
    html: emailCard(brand, origin, "Notifikasi keamanan akun", `<h1 style="margin:0 0 12px;font-size:18px">${esc(title)}</h1><p>${esc(summary)}</p><p>Aktivitas: ${esc(label)}<br>Waktu: ${esc(time)}<br>Status: Berhasil</p><p><strong>Tidak mengenali aktivitas ini?</strong></p><p>${esc(warning)}</p><p style="font-size:12px;color:${MUTED}">Email ini dikirim secara otomatis oleh sistem ${esc(brand.name)}.</p><p style="font-size:11px;color:${MUTED}">Referensi: ${reference}</p>`),
  };
}

/** Best-effort security notice; never include passwords or reset tokens. */
export async function notifyPasswordChanged(userId: string, activity: PasswordActivity): Promise<void> {
  if (!emailConfigured()) return;
  try {
    const { getSql } = await import("./db");
    const { readBranding } = await import("./session-api");
    const sql = await getSql();
    const [user] = await sql<{ email: string }>`select email from "user" where id = ${userId}`;
    if (!user?.email) return;
    const brand = await readBranding();
    const configuredOrigin = process.env.BETTER_AUTH_URL?.trim();
    const origin = configuredOrigin ? new URL(configuredOrigin).origin : null;
    await sendEmail({ to: user.email, ...passwordNoticeEmail(brand, activity, origin) });
  } catch {
    console.error("[security] password change notification failed");
  }
}
