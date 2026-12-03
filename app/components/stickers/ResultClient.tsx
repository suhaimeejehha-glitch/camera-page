"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { BoothHeader } from "@/app/components/ui/BoothHeader";
import { IconArrowRight, IconCheck, IconInfo, IconPrinter } from "@/app/components/ui/StudioIcons";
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
  const [driveAuthUrl, setDriveAuthUrl] = useState<string | null>(null);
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

  const handleRetryDrive = useCallback(() => {
    try {
      sessionStorage.removeItem("photobooth_drive_qr");
    } catch {}
    folderPromiseRef.current = null;
    folderIdRef.current = null;
    videoUploadedRef.current = false;
    setFolderId(null);
    setDriveQr(null);
    setIsDriveReady(false);
    setDriveError(null);
    setDriveAuthUrl(null);
    setExportError(null);
    setDriveRetryCount((c) => c + 1);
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
            if (!res.ok) {
              const errData = (await res.json().catch(() => null)) as {
                error?: string;
                code?: string;
                authUrl?: string;
              } | null;
              const authErr = new Error(errData?.error ?? "ไม่สามารถสร้างโฟลเดอร์ Drive ได้") as Error & {
                code?: string;
                authUrl?: string;
              };
              authErr.code = errData?.code ?? (res.status === 401 ? "DRIVE_AUTH_EXPIRED" : undefined);
              authErr.authUrl = errData?.authUrl;
              throw authErr;
            }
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
          setDriveAuthUrl(null);
          setDriveQr(state);
          setIsDriveReady(true);
        }
        sessionStorage.setItem("photobooth_drive_qr", JSON.stringify(state));
      } catch (err) {
        folderPromiseRef.current = null;
        const typedErr = err as Error & { code?: string; authUrl?: string };
        const isAuthExpired = typedErr?.code === "DRIVE_AUTH_EXPIRED";
        if (isAuthExpired) {
          console.warn("Drive OAuth expired during folder init:", typedErr.message);
        } else {
          console.warn("Init drive folder error:", err);
        }
        if (!cancelled) {
          setDriveAuthUrl(isAuthExpired ? typedErr.authUrl || "/api/auth/google" : null);
          setDriveError(
            isAuthExpired
              ? typedErr.message || "สิทธิ์เชื่อมต่อ Google Drive หมดอายุ กรุณาเชื่อมต่อบัญชี Google ใหม่"
              : "ไม่สามารถสร้างโฟลเดอร์ Google Drive ได้ กรุณาลองใหม่"
          );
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
          const errData = (await upRes.json().catch(() => null)) as {
            error?: string;
            code?: string;
            authUrl?: string;
          } | null;
          console.warn("[Drive Upload] Direct video upload response not ok:", errData);
          if (!cancelled) {
            if (errData?.code === "DRIVE_AUTH_EXPIRED" || upRes.status === 401) {
              try {
                sessionStorage.removeItem("photobooth_drive_qr");
              } catch {}
              folderPromiseRef.current = null;
              folderIdRef.current = null;
              setFolderId(null);
              setDriveQr(null);
              setIsDriveReady(false);
              setDriveAuthUrl(errData?.authUrl || "/api/auth/google");
              setDriveError(
                errData?.error || "สิทธิ์เชื่อมต่อ Google Drive หมดอายุ กรุณาเชื่อมต่อบัญชี Google ใหม่"
              );
            }
            setVideoStatus("failed");
          }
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
            code?: string;
            authUrl?: string;
          } | null;
          const isAuthExpired =
            errData?.code === "DRIVE_AUTH_EXPIRED" || uploadRes.status === 401;
          if (isAuthExpired) {
            console.warn("Drive auth expired during photo sync:", errData?.error);
            try {
              sessionStorage.removeItem("photobooth_drive_qr");
            } catch {}
            folderPromiseRef.current = null;
            folderIdRef.current = null;
            if (!cancelled) {
              setFolderId(null);
              setDriveQr(null);
              setIsDriveReady(false);
              setDriveAuthUrl(errData?.authUrl || "/api/auth/google");
              setDriveError(
                errData?.error || "สิทธิ์เชื่อมต่อ Google Drive หมดอายุ กรุณาเชื่อมต่อบัญชี Google ใหม่"
              );
            }
            return;
          }

          console.warn("Photo sync to Drive failed:", errData?.error);
          if (!cancelled) {
            setExportError(errData?.error ?? "อัปโหลดไฟล์เข้า Drive ไม่สำเร็จ");
          }
          return;
        }

        if (videoBlobCache && formData.has("video")) {
          videoUploadedRef.current = true;
          if (!cancelled) setVideoStatus("ready");
        }
      } catch (error) {
        console.warn("Background sync error:", error);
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
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-between gap-2 sm:gap-3 print:hidden">
        <BoothHeader
          title="CUSTOMIZE & PRINT"
          theme="dark"
          currentStep={5}
        />

        {/* พื้นที่หลักแบบ 2 คอลัมน์สมดุล: ซ้าย 50% แถบรูปคู่ | ขวา 50% QR + สติกเกอร์ */}
        <div className="grid min-h-0 w-full max-w-7xl flex-1 grid-cols-1 gap-4 landscape:grid-cols-12 landscape:gap-5 items-stretch select-none">
          
          {/* คอลัมน์ซ้าย: สเตจตัวอย่างแถบรูปคู่ 2 แถบ */}
          <div className="flex min-h-0 flex-col items-center justify-between gap-3 rounded-[28px] sm:rounded-[34px] border-2 border-zinc-800/90 bg-zinc-950/90 p-3 sm:p-5 shadow-2xl backdrop-blur-md landscape:col-span-6 overflow-hidden">
            <div className="flex w-full items-center justify-between px-1 shrink-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1 font-mono text-xs sm:text-sm font-black text-amber-300 uppercase">
                PREVIEW • {shots} ช็อต ({orientation === "vertical" ? "แนวตั้ง" : "แนวนอน"})
              </span>
              <span className="font-mono text-xs sm:text-sm font-bold text-zinc-400">
                พิมพ์คู่ 2 แถบ (4×6&quot;)
              </span>
            </div>

            <div className="flex min-h-0 w-full flex-1 items-center justify-center">
              {orientation === "vertical" ? (
                <div className="flex items-center justify-center gap-3 sm:gap-4">
                  <div className="relative">
                    <StripPreview
                      frame={frame}
                      photos={photos}
                      filterCss={activeTone.cssFilter}
                      sizeVariant="result"
                    >
                      <StickerCanvas
                        stickers={placedStickers}
                        isHorizontal={false}
                        readOnly
                      />
                    </StripPreview>
                  </div>

                  <div className="relative">
                    <StripPreview
                      frame={frame}
                      photos={photos}
                      filterCss={activeTone.cssFilter}
                      sizeVariant="result"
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
                <div className="flex flex-col items-center justify-center gap-3">
                  <div className="relative">
                    <StripPreview
                      frame={frame}
                      photos={photos}
                      filterCss={activeTone.cssFilter}
                      sizeVariant="result"
                    >
                      <StickerCanvas
                        stickers={placedStickers}
                        isHorizontal={true}
                        readOnly
                      />
                    </StripPreview>
                  </div>

                  <div className="relative">
                    <StripPreview
                      frame={frame}
                      photos={photos}
                      filterCss={activeTone.cssFilter}
                      sizeVariant="result"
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
            </div>
          </div>

          {/* คอลัมน์ขวา: QR รับไฟล์แนวนอน (บน) + แผงเลือกสติกเกอร์กว้างสบายตา (ล่าง) */}
          <div className="flex min-h-0 flex-col gap-3 sm:gap-4 landscape:col-span-6">
            
            {/* โซนบน: การ์ด QR Code แบบแนวนอน ประหยัดพื้นที่แนวตั้ง อ่านง่าย */}
            <div className="flex shrink-0 flex-col gap-3 rounded-[26px] sm:rounded-[30px] border-2 border-zinc-800/90 bg-zinc-900/95 p-3.5 sm:p-4 shadow-2xl backdrop-blur-md">
              {driveError ? (
                <div className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-rose-500/40 bg-rose-950/30 p-4 text-center">
                  <span className="text-sm sm:text-base font-bold text-rose-200 leading-relaxed">
                    {driveError}
                  </span>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {driveAuthUrl ? (
                      <a
                        href={`${driveAuthUrl}${driveAuthUrl.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(
                          typeof window !== "undefined"
                            ? `${window.location.origin}/result?frame=${frame.id}&shots=${shots}&orientation=${orientation}`
                            : `/result?frame=${frame.id}&shots=${shots}&orientation=${orientation}`
                        )}`}
                        onClick={() => {
                          try {
                            sessionStorage.removeItem("photobooth_drive_qr");
                          } catch {}
                        }}
                        className="inline-flex h-12 items-center justify-center rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-6 text-sm sm:text-base font-black text-white shadow-lg transition active:scale-95 hover:from-red-600 hover:to-amber-500 border border-amber-300/40 touch-manipulation cursor-pointer"
                      >
                        เชื่อมต่อ Google Drive ใหม่
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleRetryDrive}
                      className="inline-flex h-12 items-center justify-center rounded-full border-2 border-zinc-600 bg-zinc-800 px-6 text-sm sm:text-base font-black text-white hover:bg-zinc-700 transition active:scale-95 touch-manipulation cursor-pointer"
                    >
                      ลองใหม่
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4 sm:gap-5">
                  <div className="flex h-28 w-28 sm:h-[clamp(112px,14.5dvh,152px)] sm:w-[clamp(112px,14.5dvh,152px)] shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-zinc-700 bg-white p-2 shadow-md">
                    {driveQr ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={driveQr.qrDataUrl}
                        alt="Google Drive QR Code"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-center">
                        <div className="h-7 w-7 animate-spin rounded-full border-3 border-amber-400 border-t-transparent" />
                        <span className="font-mono text-[11px] font-bold text-zinc-600">
                          กำลังเตรียม QR
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 text-left">
                    <div>
                      <p className="font-mono text-[11px] sm:text-xs font-black tracking-widest text-amber-400 uppercase">
                        DIGITAL DOWNLOAD
                      </p>
                      <h3 className="text-base sm:text-lg lg:text-xl font-black text-white tracking-tight">
                        สแกนรับรูป &amp; วิดีโอ (Google Drive)
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {videoStatus === "ready" && !isFileSyncing ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3.5 py-1 font-mono text-xs sm:text-sm font-bold text-emerald-300 border border-emerald-500/40 shadow-sm">
                          <IconCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>ไฟล์พร้อมดาวน์โหลดแล้ว</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3.5 py-1 font-mono text-xs sm:text-sm font-bold text-amber-300 border border-amber-500/40 animate-pulse shadow-sm">
                          <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
                          <span>กำลังอัปโหลดไฟล์...</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs sm:text-sm text-zinc-400">
                      <IconInfo className="h-4 w-4 text-amber-300 shrink-0" />
                      <span className="truncate">ถ้าวิดีโอยังไม่เล่น กด <strong className="text-zinc-200">···</strong> มุมขวา → ดาวน์โหลด</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* โซนล่าง: แผงเลือกสติกเกอร์พร้อม Scroll เฉพาะกรอบด้านใน */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-[26px] sm:rounded-[30px] border-2 border-zinc-800/90 bg-zinc-900/95 p-3.5 sm:p-4 shadow-2xl backdrop-blur-md overflow-hidden">
              <div className="flex items-center justify-between gap-3 shrink-0 px-0.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs sm:text-sm lg:text-base font-black tracking-wider text-amber-400 uppercase">
                    STICKER THEMES
                  </span>
                  <span className="hidden sm:inline text-xs sm:text-sm font-bold text-zinc-400">
                    • แตะเพื่อเลือกตกแต่ง
                  </span>
                </div>

                {placedStickers.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleSelectTheme("none")}
                    className="rounded-full border-2 border-rose-500/60 bg-rose-950/70 px-4 sm:px-5 py-1.5 font-mono text-xs sm:text-sm font-black text-rose-200 transition hover:bg-rose-900/80 active:scale-95 touch-manipulation cursor-pointer"
                  >
                    ล้างสติกเกอร์
                  </button>
                ) : null}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:#52525b_transparent]">
                <StickerPicker
                  themes={STICKER_THEMES}
                  activeThemeId={selectedThemeId}
                  onSelectTheme={handleSelectTheme}
                />
              </div>

              {exportError ? (
                <p className="shrink-0 text-xs sm:text-sm font-bold text-rose-400">{exportError}</p>
              ) : null}
            </div>
          </div>
        </div>

        {/* แถบ Footer ด้านล่าง: ข้อมูลกรอบฝั่งซ้าย + ปุ่มสั่งพิมพ์/เสร็จสิ้นขนาดใหญ่ฝั่งขวา */}
        <div className="flex w-full max-w-7xl shrink-0 items-center justify-between gap-4 border-t border-zinc-800/80 pt-2.5">
          <div className="hidden sm:flex items-center gap-2.5 text-sm lg:text-base font-bold text-zinc-400">
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-zinc-200">
              กรอบ: {frame.name}
            </span>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-zinc-300">
              โทนสี: {activeTone.name}
            </span>
          </div>

          <div className="flex flex-1 sm:flex-initial items-center justify-end gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting || photos.length === 0}
              className="inline-flex h-15 sm:h-[clamp(62px,8.2dvh,86px)] flex-1 sm:flex-initial sm:min-w-[clamp(260px,22vw,360px)] items-center justify-center gap-3 rounded-full bg-white px-9 sm:px-14 text-lg sm:text-[clamp(20px,2.4dvh,28px)] font-black text-zinc-950 shadow-2xl transition active:scale-95 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation cursor-pointer ring-4 ring-white/25"
            >
              <IconPrinter className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
              <span>{isPrinting ? "กำลังเตรียมพิมพ์..." : "สั่งพิมพ์ (PRINT)"}</span>
            </button>

            {hasPrinted ? (
              <button
                type="button"
                onClick={handleFinishSession}
                className="inline-flex h-15 sm:h-[clamp(62px,8.2dvh,86px)] sm:min-w-[clamp(230px,20vw,320px)] items-center justify-center gap-3 rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-9 sm:px-12 text-lg sm:text-[clamp(20px,2.4dvh,28px)] font-black text-amber-100 shadow-xl shadow-red-700/40 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-3 border-amber-300/60 touch-manipulation cursor-pointer"
              >
                <span>เสร็จสิ้น ({postPrintSeconds}s)</span>
                <IconArrowRight className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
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
