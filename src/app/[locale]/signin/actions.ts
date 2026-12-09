"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { normalizePhone } from "@/lib/phone";
import { otpSchema } from "@/lib/validators";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { verifyTurnstile } from "@/lib/turnstile";

const PHONE_COOKIE = "otp_phone"; // holds the phone number or the email address
const isPhoneMode = () => process.env.AUTH_METHOD === "phone";
const emailOk = (v: string) => v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function hash(value: string) {
  return createHash("sha256")
    .update(value + (process.env.RATE_LIMIT_SALT ?? ""))
    .digest("hex")
    .slice(0, 32);
}

export async function sendCode(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const back = (err: string) => redirect({ href: `/signin?error=${err}`, locale });

  // honeypot: real people leave this empty
  if (formData.get("website")) return back("failed");

  const phoneMode = isPhoneMode();
  let phone: string | null;
  if (phoneMode) {
    const dial = String(formData.get("dial") ?? "250");
    phone = normalizePhone(String(formData.get("phone") ?? ""), dial);
    if (!phone) return back("phone");
  } else {
    phone = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!emailOk(phone)) return back("email");
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

  const human = await verifyTurnstile(String(formData.get("cf-turnstile-response") ?? "") || null, ip);
  if (!human) return back("human");

  // SMS pumping defence: 3 codes/hour per phone, 10/hour per IP
  const admin = createAdminClient();
  const phoneOk = await admin.rpc("check_rate_limit", {
    p_key: hash(phone), p_action: "otp_phone", p_max: 3, p_window: "1 hour",
  });
  const ipOk = await admin.rpc("check_rate_limit", {
    p_key: hash(ip ?? "unknown"), p_action: "otp_ip", p_max: 10, p_window: "1 hour",
  });
  if (phoneOk.data !== true || ipOk.data !== true) return back("slow");

  const supabase = await createClient();
  const channel = process.env.OTP_CHANNEL === "whatsapp" ? "whatsapp" : "sms";
  const { error } = phoneMode
    ? await supabase.auth.signInWithOtp({ phone, options: { channel } })
    : await supabase.auth.signInWithOtp({ email: phone, options: { shouldCreateUser: true } });
  if (error) return back("failed");

  (await cookies()).set(PHONE_COOKIE, phone, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", maxAge: 600, path: "/",
  });
  return redirect({ href: "/signin/verify", locale });
}

export async function verifyCode(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const back = (err: string) => redirect({ href: `/signin/verify?error=${err}`, locale });

  const phone = (await cookies()).get(PHONE_COOKIE)?.value;
  if (!phone) return redirect({ href: "/signin", locale });

  const code = otpSchema.safeParse(String(formData.get("code") ?? "").trim());
  if (!code.success) return back("code");

  const admin = createAdminClient();
  const ok = await admin.rpc("check_rate_limit", {
    p_key: hash(phone), p_action: "otp_verify", p_max: 5, p_window: "10 minutes",
  });
  if (ok.data !== true) return back("slow");

  const supabase = await createClient();
  const { data, error } = phone.includes("@")
    ? await supabase.auth.verifyOtp({ email: phone, token: code.data, type: "email" })
    : await supabase.auth.verifyOtp({ phone, token: code.data, type: "sms" });
  if (error || !data.user) return back("code");

  (await cookies()).delete(PHONE_COOKIE);

  const { data: profile } = await supabase
    .from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  return redirect({ href: profile ? "/" : "/welcome", locale });
}
