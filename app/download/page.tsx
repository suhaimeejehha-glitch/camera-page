import { Suspense } from "react";
import { DownloadClient } from "@/app/components/download/DownloadClient";

export const metadata = {
  title: "ดาวน์โหลดภาพถ่าย & วิดีโอ | Studio Photobooth",
  description: "ดาวน์โหลดภาพถ่าย Photobooth Strip และวิดีโอภาพเคลื่อนไหวคุณภาพสูงของคุณ",
};

export default function DownloadPage() {
  return (
    <main className="min-h-dvh w-full bg-[#0c0a10] text-zinc-100 flex flex-col items-center justify-start p-4 sm:p-6 font-sans">
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-3 border-amber-400 border-t-transparent" />
            <p className="font-mono text-sm font-bold text-zinc-400">LOADING STUDIO...</p>
          </div>
        }
      >
        <DownloadClient />
      </Suspense>
    </main>
  );
}
