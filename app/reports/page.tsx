"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type Report = {
  id: string;
  description: string;
  status: string;
  photo_path: string;
  created_at: string;
};

const STATUS_AR: Record<string, string> = {
  open: "مفتوح",
  verified: "مؤكد",
  rejected: "مرفوض",
  cleaned: "تم التنظيف",
};

export default function ReportsPage() {
  const supabase = createClient();
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase
      .from("reports")
      .select("id, description, status, photo_path, created_at")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setReports((data as Report[]) ?? []);
        setLoaded(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function photoUrl(path: string) {
    return supabase.storage.from("cleanpulse-photos").getPublicUrl(path).data.publicUrl;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#16834a]">البلاغات</h1>
        <Link href="/report" className="rounded-lg bg-[#16834a] px-4 py-2 text-white">
          بلاغ جديد
        </Link>
      </div>

      {error && <p className="text-red-600">{error}</p>}
      {loaded && reports.length === 0 && !error && <p className="text-gray-600">لا توجد بلاغات بعد.</p>}

      <ul className="grid gap-4">
        {reports.map((r) => (
          <li key={r.id} className="flex gap-4 rounded-2xl bg-white p-4 shadow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(r.photo_path)} alt="" className="h-24 w-24 rounded-lg object-cover" />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{r.description}</p>
              <span className="text-sm text-[#16834a]">{STATUS_AR[r.status] ?? r.status}</span>
              <span className="text-xs text-gray-500">{new Date(r.created_at).toLocaleString("ar")}</span>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
