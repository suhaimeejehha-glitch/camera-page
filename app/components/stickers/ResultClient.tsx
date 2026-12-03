"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { BoothHeader } from "@/app/components/ui/BoothHeader";
import { IconCheck, IconInfo, IconPrinter } from "@/app/components/ui/StudioIcons";
import { StripPreview } from "@/app/components/booth/StripPreview";
import { StickerCanvas } from "@/app/components/stickers/StickerCanvas";
import { StickerPicker } from "@/app/components/stickers/StickerPicker";
import {
  getFrameById,
  parseOrientation,
  parseShotCount,
} from "@/lib/frames";
import { STICKER_THEMES, getPlacedStickersForTheme } from "@/lib/stickers";
import { renderPhotoboothStrip, renderPrintSheet } from "@/lib/canvasRenderer";
import { clearMotionFrames, clearSessionPhotos, loadMotionFrames, loadSessionPhotos } from "@/lib/mediaStore";
import { createMotionVideoBlob, type MotionVideoResult } from "@/lib/videoBuilder";
import { PHOTO_TONES, type PhotoTone } from "@/lib/filters";
import { redeemMemberPoints } from "@/lib/pointsStore";
import type { PhotoShot, PlacedSticker } from "@/types/photobooth";

const STORAGE_KEY = "photobooth_photos";
const SELECTED_TONE_KEY = "photobooth_selected_tone";

export interface DriveQrState {
  qrDataUrl: string;
  folderUrl: string;
  folderId?: string;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function ResultClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const frameIdParam = searchParams.get("frame");
  const shots = parseShotCount(searchParams.get("shots"));
  const orientation = parseOrientation(searchParams.get("orientation"));
  const frame = useMemo(
    () => getFrameById(frameIdParam, shots, orientation),
    [frameIdParam, shots, orientation]
  );

  const [photos, setPhotos] = useState<PhotoShot[]>([]);
  const [selectedToneId, setSelectedToneId] = useState<string>("normal");

  const [placedStickers, setPlacedStickers] = useState<PlacedSticker[]>([]);
  const [selectedThemeId, setSelectedThemeId] = useState<string>("none");

  const [driveQr, setDriveQr] = useState<DriveQrState | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveRetryCount, setDriveRetryCount] = useState(0);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [isDriveReady, setIsDriveReady] = useState(false);
  const [isFileSyncing, setIsFileSyncing] = useState(false);
  const [videoBlobCache, setVideoBlobCache] = useState<MotionVideoResult | null>(null);
  const [videoStatus, setVideoStatus] = useState<"rendering" | "uploading" | "ready" | "failed">("rendering");

  const [printStripUrl, setPrintStripUrl] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [hasPrinted, setHasPrinted] = useState(false);
  const [postPrintSeconds, setPostPrintSeconds] = useState(15);
  const [exportError, setExportError] = useState<string | null>(null);

  const printTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const folderIdRef = useRef<string | null>(null);
  const videoUploadedRef = useRef<boolean>(false);
  const isPreparingVideoRef = useRef(false);
  const currentRenderedKeyRef = useRef<string | null>(null);
  const folderPromiseRef = useRef<Promise<{ folderId: string; folderUrl: string }> | null>(null);

  const activeTone = useMemo<PhotoTone>(
    () => PHOTO_TONES.find((t) => t.id === selectedToneId) ?? PHOTO_TONES[0],
    [selectedToneId]
  );

  // โหลดรูปภาพและโทนสีที่เลือกมาจาก IndexedDB (หลัก) หรือ sessionStorage (สำรอง)
  useEffect(() => {
    loadSessionPhotos().then((stored) => {
      try {
        const savedTone = sessionStorage.getItem(SELECTED_TONE_KEY);
        if (savedTone) {
          setSelectedToneId(savedTone);
        }
      } catch {
        // ข้ามถ้าอ่าน storage ไม่ได้
      }

      if (stored && stored.length > 0) {
        setPhotos(stored);
      } else {
        try {
          const rawSelected = sessionStorage.getItem(STORAGE_KEY);
          if (rawSelected) {
            const parsed = JSON.parse(rawSelected) as PhotoShot[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setPhotos(parsed);
            }
          }
        } catch {}
      }
    });

    return () => {
      if (printTimerRef.current) clearTimeout(printTimerRef.current);
    };
  }, []);

  // 1. สร้างโฟลเดอร์ Google Drive ล่วงหน้าทันที เพื่อให้แสดง QR Code ได้อัตโนมัติภายใน <1 วินาที!
  useEffect(() => {
    let cancelled = false;

    async function initDriveFolder() {
      try {
        const raw = sessionStorage.getItem("photobooth_drive_qr");
        if (raw) {
          const parsed = JSON.parse(raw) as DriveQrState;
          if (parsed && parsed.qrDataUrl) {
            folderIdRef.current = parsed.folderId || null;
            if (parsed.folderId) setFolderId(parsed.folderId);
            setDriveQr(parsed);
            setIsDriveReady(true);
            return;
          }
        }
      } catch {}

      // ใช้ Promise ตัวเดียวกันสำหรับ Component Mount ครั้งนี้ ป้องกันการยิงซ้ำ
      try {
        if (!folderPromiseRef.current) {
          folderPromiseRef.current = (async () => {
            const fd = new FormData();
            fd.append("action", "create-folder");
            const res = await fetch("/api/upload-drive", {
              method: "POST",
              body: fd,
            });
            if (!res.ok) throw new Error("ไม่สามารถสร้างโฟลเดอร์ Drive ได้");
            return (await res.json()) as { folderId: string; folderUrl: string };
          })();
        }

        const data = await folderPromiseRef.current;
        if (!data || !data.folderId) throw new Error("Invalid folder data");

        folderIdRef.current = data.folderId;
        if (cancelled) return;
        setFolderId(data.folderId);

        // QR Code ชี้ตรงไปที่ Google Drive โฟลเดอร์ของลูกค้าตามปกติ
        const qrDataUrl = await QRCode.toDataURL(data.folderUrl, {
          width: 280,
          margin: 1,
          color: {
            dark: "#09090b",
            light: "#ffffff",
          },
        });

        const state: DriveQrState = {
          qrDataUrl,
          folderUrl: data.folderUrl,
          folderId: data.folderId,
        };

        if (!cancelled) {
          setDriveError(null);
          setDriveQr(state);
          setIsDriveReady(true);
        }
        sessionStorage.setItem("photobooth_drive_qr", JSON.stringify(state));
      } catch (err) {
        folderPromiseRef.current = null;
        console.error("Init drive folder error:", err);
        if (!cancelled) {
          setDriveError("ไม่สามารถสร้างโฟลเดอร์ Google Drive ได้ กรุณาลองใหม่");
        }
      }
    }

    void initDriveFolder();

    return () => {
      cancelled = true;
    };
  }, [driveRetryCount]);

  // 2. สร้างไฟล์วิดีโอภาพเคลื่อนไหว (MP4 แนวนอนเต็มตา 3.5 วิ) ในพื้นหลัง
  useEffect(() => {
    if (photos.length === 0) return;
    if (isPreparingVideoRef.current) return;
    const renderKey = `${activeTone.id}:${orientation}`;
    if (currentRenderedKeyRef.current === renderKey) return;

    let cancelled = false;
    isPreparingVideoRef.current = true;

    async function prepareMedia() {
      try {
        setVideoStatus((prev) => (prev === "ready" ? "ready" : "rendering"));
        const motionFrames = await loadMotionFrames();

        // สร้างวิดีโอ 3.0 วินาที (.mp4) รองรับทั้ง 1, 2, 3, 4 ภาพ และแนวตั้ง/แนวนอนตามกรอบที่เลือก
        const res = await createMotionVideoBlob(motionFrames, photos, {
          durationSeconds: 3.0,
          orientation, // รองรับทั้งแนวตั้ง (vertical) และแนวนอน (horizontal)
          filterCss: activeTone.cssFilter,
        });

        isPreparingVideoRef.current = false;
        if (cancelled) return;

        if (!res) {
          console.warn("[ResultClient] createMotionVideoBlob returned null");
          setVideoStatus("failed");
          return;
        }

        currentRenderedKeyRef.current = renderKey;
        videoUploadedRef.current = false; // ให้ส่งเวอร์ชันโทนสีล่าสุดเข้า Drive
        setVideoBlobCache(res);
      } catch (err) {
        isPreparingVideoRef.current = false;
        console.error("Prepare motion media error:", err);
        if (!cancelled) setVideoStatus("failed");
      }
    }

    void prepareMedia();

    return () => {
      cancelled = true;
      isPreparingVideoRef.current = false;
    };
  }, [photos, orientation, activeTone.id, activeTone.cssFilter]);

  // 2.1 อัปโหลดวิดีโอภาพเคลื่อนไหวเข้า Drive ทันทีที่วิดีโอและโฟลเดอร์พร้อม (แยก Request อิสระ)
  useEffect(() => {
    const targetFolderId = folderId || folderIdRef.current;
    if (!videoBlobCache || !targetFolderId || videoUploadedRef.current) return;
    let cancelled = false;

    async function uploadVideo(video: MotionVideoResult, fId: string) {
      if (videoUploadedRef.current) return;
      try {
        setVideoStatus("uploading");
        const vFd = new FormData();
        vFd.append("folderId", fId);
        vFd.append("video", video.blob, video.filename);
        const upRes = await fetch("/api/upload-drive", {
          method: "POST",
          body: vFd,
        });
        if (upRes.ok) {
          videoUploadedRef.current = true;
          if (!cancelled) setVideoStatus("ready");
          console.log("[Drive Upload] Motion video uploaded successfully!");
        } else {
          console.warn("[Drive Upload] Direct video upload response not ok:", await upRes.text());
          if (!cancelled) setVideoStatus("failed");
        }
      } catch (err) {
        console.error("Direct video upload error:", err);
        if (!cancelled) setVideoStatus("failed");
      }
    }

    void uploadVideo(videoBlobCache, targetFolderId);
    return () => {
      cancelled = true;
    };
  }, [videoBlobCache, folderId]);

  // 3. อัปโหลดรูปภาพปริ้นต์ (Photo Strip พร้อมฟิลเตอร์โทนสีและสติกเกอร์) เข้าโฟลเดอร์ Google Drive
  useEffect(() => {
    const targetFolderId = folderId || folderIdRef.current;
    if (photos.length === 0 || !isDriveReady || !targetFolderId) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsFileSyncing(true);
      setExportError(null);
      try {
        const stripDataUrl = await renderPhotoboothStrip({
          frame,
          photos,
          stickers: placedStickers,
          filterCss: activeTone.cssFilter,
        });
        if (cancelled) return;

        setPrintStripUrl(stripDataUrl);
        const stripBlob = await dataUrlToBlob(stripDataUrl);

        const formData = new FormData();
        formData.append("folderId", targetFolderId);
        formData.append("photo", stripBlob, "photo-strip.png");

        // ส่งวิดีโอ Fallback หากยังไม่ได้อัปโหลด
        if (videoBlobCache && !videoUploadedRef.current) {
          formData.append("video", videoBlobCache.blob, videoBlobCache.filename);
        }

        const uploadRes = await fetch("/api/upload-drive", {
          method: "POST",
          body: formData,
        });

        if (!uploadRes.ok) {
          const errData = (await uploadRes.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errData?.error ?? "อัปโหลดไฟล์เข้า Drive ไม่สำเร็จ");
        }

        if (videoBlobCache && formData.has("video")) {
          videoUploadedRef.current = true;
          if (!cancelled) setVideoStatus("ready");
        }
      } catch (error) {
        console.error("Background sync error:", error);
        if (!cancelled) {
          const msg =
            error instanceof Error
              ? error.message
              : "กำลังซิงค์ไฟล์เข้า Google Drive...";
          setExportError(msg);
        }
      } finally {
        if (!cancelled) setIsFileSyncing(false);
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [frame, photos, placedStickers, activeTone, videoBlobCache, isDriveReady, folderId]);

  const handleSelectTheme = (themeId: string) => {
    setSelectedThemeId(themeId);
    const newStickers = getPlacedStickersForTheme(themeId, orientation);
    setPlacedStickers(newStickers);
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    setExportError(null);
    try {
      // หัก 10 แต้มจริงเฉพาะเมื่อมาถึงขั้นตอนสั่งพิมพ์รูปเท่านั้น ป้องกันแต้มสูญหายหากระบบมีปัญหาก่อนหน้านี้
      try {
        const pendingRedeemPhone = sessionStorage.getItem("photobooth_pending_redeem");
        if (pendingRedeemPhone) {
          const res = await redeemMemberPoints(pendingRedeemPhone);
          if (res.success) {
            sessionStorage.removeItem("photobooth_pending_redeem");
          }
        }
      } catch (err) {
        console.warn("Deduct pending points error:", err);
      }

      const stripDataUrl = await renderPhotoboothStrip({
        frame,
        photos,
        stickers: placedStickers,
        filterCss: activeTone.cssFilter,
      });

      // สร้างแผ่นพิมพ์ขนาด 4x6 นิ้ว (ถ้าเป็นกรอบแนวตั้ง จะวาง 2 แถบคู่กันเป็น 2 ชุดสำหรับตัดแบ่ง)
      const printSheetDataUrl = await renderPrintSheet(stripDataUrl, orientation);
      setPrintStripUrl(printSheetDataUrl);

      if (printTimerRef.current) clearTimeout(printTimerRef.current);
      printTimerRef.current = setTimeout(() => {
        window.print();
        setIsPrinting(false);
        setHasPrinted(true);
        setPostPrintSeconds(15);
      }, 150);
    } catch (error) {
      console.error("Print failed:", error);
      setExportError("ไม่สามารถเตรียมไฟล์สำหรับปริ้นต์ได้ กรุณาลองอีกครั้ง");
      setIsPrinting(false);
    }
  };

  const handleFinishSession = useCallback(() => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem("photobooth_all_photos");
      sessionStorage.removeItem("photobooth_drive_qr");
      sessionStorage.removeItem("photobooth_pending_redeem");
    } catch {}
    void clearMotionFrames();
    void clearSessionPhotos();
    router.replace("/thank-you");
  }, [router]);

  // หลังสั่งปริ้นต์แล้ว หากลูกค้าไม่กดเองจะพาเข้าหน้า Thank You อัตโนมัติใน 15 วินาที
  useEffect(() => {
    if (!hasPrinted || isPrinting) return;

    if (postPrintSeconds <= 0) {
      handleFinishSession();
      return;
    }

    const timer = setTimeout(() => {
      setPostPrintSeconds((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [hasPrinted, isPrinting, postPrintSeconds, handleFinishSession]);

  return (
    <>
      {/* หน้าจอใช้งานปกติบนตู้ (ซ่อนตอนสั่ง Print) */}
      <div className="flex min-h-0 w-full flex-1 flex-col items-center print:hidden">
        <BoothHeader
          title="CUSTOMIZE & PRINT"
          theme="dark"
          currentStep={5}
        />

        {/* พื้นที่หลัก: แถบรูปคู่ 2 ชุดทางซ้าย | QR Code Google Drive + สติกเกอร์ + สั่งปริ้นต์ทางขวา */}
        <div className="flex min-h-0 w-full max-w-7xl flex-1 flex-col items-center justify-evenly gap-4 py-1 landscape:flex-row landscape:items-center landscape:justify-center landscape:gap-8 select-none">
          
          {/* ฝั่งซ้าย: ตัวอย่างแถบรูป (แสดง 2 แถบคู่กันสำหรับแนวตั้งเหมือนหน้าตู้จริง) */}
          <div className="flex shrink-0 flex-col items-center gap-2">
            {orientation === "vertical" ? (
              <div className="flex items-center justify-center gap-2.5 rounded-[32px] sm:rounded-[36px] border-2 border-zinc-800 bg-zinc-950/90 p-3 sm:p-4 shadow-2xl backdrop-blur-md">
                {/* แถบที่ 1 (แถบหลักสำหรับแปะสติกเกอร์) */}
                <div className="relative">
                  <StripPreview
                    frame={frame}
                    photos={photos}
                    filterCss={activeTone.cssFilter}
                  >
                    <StickerCanvas
                      stickers={placedStickers}
                      isHorizontal={false}
                      readOnly
                    />
                  </StripPreview>
                </div>

                {/* แถบที่ 2 (แถบคู่แฝด สะท้อนเหมือนชุดที่ 1 สำหรับพิมพ์ 2 ชุด) */}
                <div className="relative">
                  <StripPreview
                    frame={frame}
                    photos={photos}
                    filterCss={activeTone.cssFilter}
                  >
                    <StickerCanvas
                      stickers={placedStickers}
                      isHorizontal={false}
                      readOnly
                    />
                  </StripPreview>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2.5 rounded-[32px] sm:rounded-[36px] border-2 border-zinc-800 bg-zinc-950/90 p-3 sm:p-4 shadow-2xl backdrop-blur-md">
                {/* แถบที่ 1 (แถบหลักสำหรับแปะสติกเกอร์) */}
                <div className="relative">
                  <StripPreview
                    frame={frame}
                    photos={photos}
                    filterCss={activeTone.cssFilter}
                  >
                    <StickerCanvas
                      stickers={placedStickers}
                      isHorizontal={true}
                      readOnly
                    />
                  </StripPreview>
                </div>

                {/* แถบที่ 2 (แถบคู่เหมือนชุดที่ 1 สำหรับพิมพ์ 2 ชุด) */}
                <div className="relative">
                  <StripPreview
                    frame={frame}
                    photos={photos}
                    filterCss={activeTone.cssFilter}
                  >
                    <StickerCanvas
                      stickers={placedStickers}
                      isHorizontal={true}
                      readOnly
                    />
                  </StripPreview>
                </div>
              </div>
            )}
            <p className="text-center text-xs sm:text-sm font-bold text-zinc-400">
              พรีวิวภาพพร้อมธีมสติกเกอร์ (พิมพ์ 2 แถบคู่กัน)
            </p>
          </div>

          {/* ฝั่งขวา: QR Code + สติกเกอร์ + สั่งปริ้นต์ ในดีไซน์ Dark Studio Kiosk */}
          <div className="flex max-h-full w-full flex-1 flex-col gap-3 overflow-y-auto rounded-[32px] sm:rounded-[36px] border-2 border-zinc-800 bg-zinc-900/90 p-4 sm:p-5 shadow-2xl backdrop-blur-md landscape:max-w-xl landscape:max-h-[82dvh] portrait:max-h-none md:portrait:max-h-[48dvh]">
            
            {/* โซนบน: QR Code ตรงกลาง ขนาดใหญ่ชัดเจนสำหรับมือถือสแกน */}
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl sm:rounded-3xl border-2 border-zinc-800 bg-zinc-950/80 p-3 sm:p-4 text-center shadow-lg">
              <div className="flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center overflow-hidden rounded-2xl border-2 border-zinc-700 bg-white p-2 shadow-md">
                {driveQr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={driveQr.qrDataUrl}
                    alt="Google Drive QR Code"
                    className="h-full w-full object-contain"
                  />
                ) : driveError ? (
                  <div className="flex flex-col items-center gap-2 p-2 text-center">
                    <span className="text-xs font-bold text-rose-600">{driveError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDriveError(null);
                        setDriveRetryCount((c) => c + 1);
                      }}
                      className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 cursor-pointer"
                    >
                      ลองใหม่
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-3 border-amber-400 border-t-transparent" />
                    <span className="font-mono text-xs font-bold text-zinc-400">
                      กำลังเตรียม QR...
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-sm font-bold text-zinc-300">
                สแกนด้วยมือถือเพื่อเปิดโฟลเดอร์ Google Drive และดาวน์โหลดภาพ + วิดีโอ
              </p>

              {/* สถานะการประมวลผลและการพร้อมสแกน */}
              <div className="flex flex-col items-center justify-center gap-1.5 pt-1 text-xs">
                {videoStatus === "ready" && !isFileSyncing ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3.5 py-1.5 font-mono font-bold text-emerald-300 border border-emerald-500/40 shadow-sm">
                      <IconCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>ภาพปริ้นต์ + วิดีโอ พร้อมแล้วใน Google Drive</span>
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      (หากเปิดบนมือถือแล้วยังไม่เห็น ให้ปัดหน้าจอมือถือลงเพื่อรีเฟรช 1 ครั้ง)
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3.5 py-1.5 font-mono font-bold text-amber-300 border border-amber-500/40 animate-pulse shadow-sm">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-ping" />
                    กำลังบันทึกภาพและวิดีโอลง Google Drive... (รอสักครู่)
                  </span>
                )}
              </div>

              {/* คำแนะนำสำหรับลูกค้าในการเซฟวิดีโอ */}
              <div className="mt-1 flex flex-col gap-0.5 rounded-xl bg-zinc-900/90 border border-zinc-800 p-2.5 text-left text-[11px] text-zinc-400 w-full max-w-sm">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                  <IconInfo className="h-3.5 w-3.5 shrink-0" />
                  <span>วิธีเซฟวิดีโอลงมือถือ:</span>
                </span>
                <span>หากหน้าจอ Drive ขึ้นว่า &ldquo;กำลังประมวลผลวิดีโอ&rdquo; ให้แตะจุด 3 จุด (···) มุมบนขวา แล้วเลือก &ldquo;ดาวน์โหลด&rdquo; หรือ &ldquo;ส่งสำเนา → บันทึกวิดีโอ&rdquo; เพื่อเปิดเล่นในมือถือได้ทันทีครับ</span>
              </div>
            </div>

            {/* โซนเลือกธีมสติกเกอร์สำเร็จรูป (1-Tap Auto Theme) */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <span className="font-mono text-xs sm:text-sm font-black tracking-wider text-amber-400 uppercase">
                  STICKER THEMES • เลือกธีมสติกเกอร์สำเร็จรูป (กดทีเดียวจัดวางทั้งรูป)
                </span>
                {placedStickers.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleSelectTheme("none")}
                    className="font-mono text-xs sm:text-sm font-bold text-rose-400 transition hover:underline cursor-pointer"
                  >
                    ล้างสติกเกอร์ออก
                  </button>
                ) : null}
              </div>
              <StickerPicker
                themes={STICKER_THEMES}
                activeThemeId={selectedThemeId}
                onSelectTheme={handleSelectTheme}
              />
            </div>

            {exportError ? (
              <p className="text-xs sm:text-sm font-bold text-rose-400">{exportError}</p>
            ) : null}
          </div>
        </div>

        {/* แถบปุ่ม Print และ เสร็จสิ้น ด้านล่าง ขนาดใหญ่พอดีกับจอทัชสกรีน */}
        <div className="flex w-full max-w-7xl shrink-0 items-center justify-end gap-4 pt-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting || photos.length === 0}
              className="inline-flex h-14 sm:h-16 lg:h-18 items-center justify-center gap-2.5 rounded-2xl sm:rounded-3xl bg-white px-8 sm:px-12 text-base sm:text-lg lg:text-xl font-black text-zinc-950 shadow-2xl transition active:scale-95 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation cursor-pointer ring-4 ring-white/20"
            >
              <IconPrinter className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
              <span>{isPrinting ? "กำลังเตรียมการพิมพ์..." : "สั่งพิมพ์รูป (PRINT)"}</span>
            </button>

            {hasPrinted ? (
              <button
                type="button"
                onClick={handleFinishSession}
                className="inline-flex h-14 sm:h-16 lg:h-18 items-center justify-center rounded-2xl sm:rounded-3xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-7 sm:px-10 text-base sm:text-lg lg:text-xl font-black text-amber-100 shadow-xl shadow-red-700/40 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-2 border-amber-300/40 touch-manipulation cursor-pointer"
              >
                เสร็จสิ้น ({postPrintSeconds}s) →
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* แผ่นสำหรับเครื่องปริ้นต์เท่านั้น (แสดงเฉพาะตอนสั่ง Print) */}
      {printStripUrl ? (
        <div className="hidden print:fixed print:inset-0 print:flex print:items-center print:justify-center print:bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={printStripUrl}
            alt="Print Photobooth Strip"
            className="max-h-screen max-w-full object-contain"
          />
        </div>
      ) : null}
    </>
  );
}
