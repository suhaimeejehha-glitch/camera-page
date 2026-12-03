"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  IconAlert,
  IconAperture,
  IconCamera,
  IconCheck,
  IconDownload,
  IconFolder,
  IconVideo,
} from "@/app/components/ui/StudioIcons";

interface FolderStatus {
  success: boolean;
  folderId: string;
  folderUrl: string;
  hasPhoto: boolean;
  hasVideo: boolean;
  photoUrl: string | null;
  videoUrl: string | null;
  filesCount: number;
}

export function DownloadClient() {
  const searchParams = useSearchParams();
  const folderId = searchParams.get("id");

  const [data, setData] = useState<FolderStatus | null>(null);
  const [loading, setLoading] = useState(() => Boolean(folderId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!folderId) {
      return;
    }

    let pollCount = 0;
    let timer: NodeJS.Timeout | null = null;
    let cancelled = false;

    async function checkStatus() {
      try {
        const res = await fetch(`/api/download?id=${encodeURIComponent(folderId!)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลได้");
        const json = (await res.json()) as FolderStatus;

        if (cancelled) return;
        setData(json);
        setLoading(false);

        // ถ้าไฟล์ยังไม่ครบทั้งภาพและวิดีโอ ให้ poll ต่อเนื่องทุก 2 วินาที (สูงสุด 30 รอบ ~1 นาที)
        if ((!json.hasPhoto || !json.hasVideo) && pollCount < 30) {
          pollCount++;
          timer = setTimeout(checkStatus, 2000);
        }
      } catch {
        if (!cancelled) {
          if (pollCount < 30) {
            pollCount++;
            timer = setTimeout(checkStatus, 2500);
          } else {
            setError("กำลังซิงค์ไฟล์เข้าสู่ระบบ กรุณาลองรีเฟรชหน้านี้อีกครั้ง");
            setLoading(false);
          }
        }
      }
    }

    void checkStatus();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [folderId]);

  const displayError = !folderId ? "ไม่พบรหัสโฟลเดอร์สำหรับดาวน์โหลด" : error;

  if (displayError) {
    return (
      <div className="flex min-h-[60vh] max-w-md w-full flex-col items-center justify-center gap-4 text-center p-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-950/80 border-2 border-red-500 text-red-400">
          <IconAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-white">ขออภัย เกิดข้อผิดพลาด</h2>
        <p className="text-sm text-zinc-400">{displayError}</p>
        {folderId && (
          <a
            href={`https://drive.google.com/drive/folders/${folderId}?usp=sharing`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-5 py-2.5 text-sm font-bold text-amber-300 border border-zinc-700 hover:bg-zinc-700 transition"
          >
            <IconFolder className="h-4 w-4" />
            <span>ลองเปิดใน Google Drive โดยตรง</span>
          </a>
        )}
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-amber-400 border-t-transparent" />
        <h2 className="text-lg font-bold text-white">กำลังเตรียมไฟล์ของคุณ...</h2>
        <p className="text-xs font-mono text-zinc-400">CONNECTING TO STUDIO CLOUD</p>
      </div>
    );
  }

  const isComplete = data?.hasPhoto && data?.hasVideo;

  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-5 pb-12">
      {/* Brand Header */}
      <header className="flex flex-col items-center gap-1 text-center pt-2">
        <div className="flex items-center gap-2 font-black tracking-widest text-white uppercase text-base sm:text-lg">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-red-700 text-amber-300 shadow-md border border-amber-400/40">
            <IconAperture className="h-4 w-4" />
          </span>
          <span>STUDIO PHOTOBOOTH</span>
        </div>
        <p className="text-xs text-zinc-400">บันทึกรูปภาพและวิดีโอของคุณลงในมือถือ</p>
      </header>

      {/* Sync Status Badge */}
      <div className="w-full">
        {isComplete ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-950/70 border border-emerald-500/40 px-4 py-2.5 text-xs font-bold text-emerald-300 shadow-lg">
            <IconCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>ไฟล์ของคุณพร้อมดาวน์โหลดครบถ้วนแล้ว</span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-amber-950/70 border border-amber-500/40 px-4 py-2.5 text-xs font-bold text-amber-300 shadow-lg animate-pulse">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-ping" />
            <span>กำลังประมวลผลไฟล์เพิ่มเติม... (หน้านี้จะอัปเดตอัตโนมัติ)</span>
          </div>
        )}
      </div>

      {/* 1. Photo Strip Card */}
      <div className="flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-zinc-800 bg-zinc-950/80 p-4 shadow-xl">
        <div className="flex w-full items-center justify-between border-b border-zinc-800 pb-2">
          <div className="flex items-center gap-2">
            <IconCamera className="h-4 w-4 text-amber-400" />
            <span className="text-sm font-bold text-white">รูปภาพ Photobooth Strip</span>
          </div>
          {data?.hasPhoto && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 border border-emerald-500/30">
              พร้อมโหลด
            </span>
          )}
        </div>

        {data?.hasPhoto && data.photoUrl ? (
          <div className="flex flex-col items-center gap-3 w-full">
            <div className="relative overflow-hidden rounded-2xl border border-zinc-700 bg-black/40 shadow-inner max-h-[55vh] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={data.photoUrl}
                alt="Photobooth Strip"
                className="max-h-[55vh] w-auto object-contain rounded-xl"
              />
            </div>
            <a
              href={data.photoUrl}
              download="photo-strip.png"
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-600 via-red-500 to-amber-500 font-bold text-white shadow-lg shadow-red-700/40 transition active:scale-95 text-sm"
            >
              <IconDownload className="h-4 w-4" />
              <span>บันทึกรูปภาพลงเครื่อง (Save Photo)</span>
            </a>
            <span className="text-[11px] text-zinc-400">
              * บน iPhone แตะค้างที่รูปแล้วเลือก &ldquo;เพิ่มไปยังรูปภาพ (Save Image)&rdquo;
            </span>
          </div>
        ) : (
          <div className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-800 text-center text-xs text-zinc-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <span>กำลังเตรียมรูปภาพ...</span>
          </div>
        )}
      </div>

      {/* 2. Motion Video Card */}
      <div className="flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-zinc-800 bg-zinc-950/80 p-4 shadow-xl">
        <div className="flex w-full items-center justify-between border-b border-zinc-800 pb-2">
          <div className="flex items-center gap-2">
            <IconVideo className="h-4 w-4 text-amber-400" />
            <span className="text-sm font-bold text-white">วิดีโอภาพเคลื่อนไหว (Motion Video)</span>
          </div>
          {data?.hasVideo && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 border border-emerald-500/30">
              พร้อมโหลด
            </span>
          )}
        </div>

        {data?.hasVideo && data.videoUrl ? (
          <div className="flex flex-col items-center gap-3 w-full">
            <div className="relative overflow-hidden rounded-2xl border border-zinc-700 bg-black/60 shadow-inner w-full flex items-center justify-center">
              <video
                src={data.videoUrl}
                autoPlay
                loop
                muted
                playsInline
                controls
                className="max-h-[38vh] w-full rounded-xl object-contain bg-black"
              />
            </div>
            <a
              href={data.videoUrl}
              download="photo-motion.mp4"
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 border-2 border-amber-400/50 font-bold text-amber-200 shadow-lg transition active:scale-95 hover:bg-zinc-700 text-sm"
            >
              <IconDownload className="h-4 w-4" />
              <span>บันทึกวิดีโอลงเครื่อง (Save Video)</span>
            </a>
          </div>
        ) : (
          <div className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-800 text-center text-xs text-zinc-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <span>กำลังแปลงวิดีโอภาพเคลื่อนไหว...</span>
          </div>
        )}
      </div>

      {/* 3. Google Drive Direct Button */}
      {data?.folderUrl && (
        <div className="flex w-full flex-col items-center gap-2 pt-1">
          <a
            href={data.folderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900/90 text-xs font-bold text-zinc-300 transition hover:bg-zinc-800 hover:text-white active:scale-95"
          >
            <IconFolder className="h-4 w-4" />
            <span>หรือเปิดโฟลเดอร์ต้นฉบับใน Google Drive</span>
          </a>
          <span className="text-[11px] text-zinc-500">
            รูปภาพและวิดีโอทั้งหมดถูกสำรองไว้อย่างปลอดภัยบน Google Drive
          </span>
        </div>
      )}
    </div>
  );
}
