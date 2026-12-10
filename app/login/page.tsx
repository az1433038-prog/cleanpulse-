"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function LoginPage() {
  const supabase = createClient();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else window.location.href = "/report";
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) setMessage(error.message);
      else setMessage("تم إنشاء الحساب. إذا طُلب تأكيد البريد، فافتح الرسالة ثم سجّل الدخول.");
    }
    setLoading(false);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold text-[#16834a]">
        {mode === "signin" ? "تسجيل الدخول" : "إنشاء حساب"}
      </h1>

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow">
        {mode === "signup" && (
          <label className="flex flex-col gap-1">
            الاسم الكامل
            <input
              className="rounded-lg border p-2"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </label>
        )}
        <label className="flex flex-col gap-1">
          البريد الإلكتروني
          <input
            type="email"
            className="rounded-lg border p-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1">
          كلمة المرور
          <input
            type="password"
            className="rounded-lg border p-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-[#16834a] p-2 font-semibold text-white disabled:opacity-50"
        >
          {loading ? "يرجى الانتظار..." : mode === "signin" ? "دخول" : "إنشاء الحساب"}
        </button>
        {message && <p className="text-sm text-red-600">{message}</p>}
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="text-sm text-[#16834a] underline"
      >
        {mode === "signin" ? "ليس لديك حساب؟ أنشئ واحدًا" : "لديك حساب؟ سجّل الدخول"}
      </button>

      <Link href="/" className="text-center text-sm text-gray-500 underline">
        العودة للرئيسية
      </Link>
    </main>
  );
}
