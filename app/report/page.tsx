"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function ReportPage() {
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setChecked(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function getLocation() {
    setStatus(null);
    if (!navigator.geolocation) {
      setStatus("المتصفح لا يدعم تحديد الموقع");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setStatus("تعذّر تحديد الموقع. اسمح للمتصفح بالوصول إليه ثم أعد المحاولة."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !file || !coords) return;
    if (file.size > 5 * 1024 * 1024) {
      setStatus("الصورة أكبر من 5 ميغابايت");
      return;
    }

    setBusy(true);
    setStatus(null);

    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("cleanpulse-photos")
      .upload(path, file, { contentType: file.type });
    if (upErr) {
      setStatus(upErr.message);
      setBusy(false);
      return;
    }

    const { error } = await supabase.from("reports").insert({
      reporter_id: userId,
      description,
      photo_path: path,
      latitude: coords.lat,
      longitude: coords.lng,
    });

    if (error) setStatus(error.message);
    else {
      setStatus("تم إرسال البلاغ بنجاح");
      setDescription("");
      setFile(null);
    }
    setBusy(false);
  }

  if (!checked) return <main className="p-6">...</main>;

  if (!userId) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6">
        <p>يجب تسجيل الدخول أولًا.</p>
        <Link href="/login" className="rounded-lg bg-[#16834a] px-4 py-2 text-white">
          تسجيل الدخول
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-6">
      <h1 className="text-3xl font-bold text-[#16834a]">بلاغ جديد</h1>

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow">
        <label className="flex flex-col gap-1">
          وصف النفايات
          <textarea
            className="rounded-lg border p-2"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            minLength={3}
            maxLength={1000}
            required
          />
        </label>

        <label className="flex flex-col gap-1">
          صورة
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            required
          />
        </label>

        <div className="flex flex-col gap-2">
          <button type="button" onClick={getLocation} className="rounded-lg border p-2">
            {coords ? "تم تحديد الموقع ✓" : "تحديد موقعي الحالي"}
          </button>
        </div>

        <button
          type="submit"
          disabled={busy || !file || !coords}
          className="rounded-lg bg-[#16834a] p-2 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "جارٍ الإرسال..." : "إرسال البلاغ"}
        </button>

        {status && <p className="text-sm text-gray-700">{status}</p>}
      </form>

      <Link href="/reports" className="text-center text-sm text-[#16834a] underline">
        عرض البلاغات
      </Link>
    </main>
  );
}
