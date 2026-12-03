// ไฟล์: app/components/thank-you/ThankYouClient.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FullscreenButton } from "@/app/components/ui/FullscreenButton";
import { IconAperture } from "@/app/components/ui/StudioIcons";
import { clearMotionFrames, clearSessionPhotos } from "@/lib/mediaStore";

const AUTO_RETURN_SECONDS = 30;

/**
 * หน้าจอ Thank You เต็มจอหลังจบการถ่ายและปริ้นต์
 * แสดงข้อความขอบคุณอย่างสวยงาม เรียบหรู และนับถอยหลังกลับหน้าแรก
 */
export function ThankYouClient() {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(AUTO_RETURN_SECONDS);

  const handleFinish = useCallback(() => {
    try {
      sessionStorage.removeItem("photobooth_photos");
      sessionStorage.removeItem("photobooth_drive_qr");
      sessionStorage.removeItem("photobooth_pending_redeem");
    } catch {
      // ข้ามถ้าลบ storage ไม่ได้
    }
    void clearMotionFrames();
    void clearSessionPhotos();
    router.replace("/");
  }, [router]);

  // นับถอยหลังอัตโนมัติกลับหน้า Welcome (/)
  useEffect(() => {
    if (secondsLeft <= 0) {
      handleFinish();
      return;
    }

    const timer = setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [secondsLeft, handleFinish]);

  const progressPercent = Math.max(
    0,
    Math.min(100, (secondsLeft / AUTO_RETURN_SECONDS) * 100)
  );

  return (
    <div className="relative flex min-h-dvh md:h-dvh md:max-h-dvh w-full flex-col items-center justify-between overflow-x-hidden overflow-y-auto md:overflow-hidden bg-[#140e0e] px-4 py-5 text-white sm:px-10 sm:py-6 select-none">
      {/* แสงฟุ้งสไตล์วินเทจเรโทร Red Velvet & Marquee Amber */}
      <div className="pointer-events-none absolute -top-28 -left-28 h-96 w-96 rounded-full bg-red-700/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-28 h-[28rem] w-[28rem] rounded-full bg-amber-500/20 blur-3xl" />

      {/* แถบบน */}
      <div className="relative z-10 flex w-full max-w-7xl items-center justify-between shrink-0">
        <div className="inline-flex items-center gap-3 font-mono text-sm sm:text-base lg:text-lg font-black tracking-widest text-zinc-200 uppercase">
          <span className="inline-flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-2xl bg-red-700 text-amber-300 shadow-xl shadow-red-700/50 border border-amber-400/40">
            <IconAperture className="h-5 w-5 sm:h-6 sm:w-6" />
          </span>
          <span>STUDIO BOOTH // COMPLETE</span>
        </div>

        <FullscreenButton />
      </div>

      {/* โซนกลาง: ข้อความ THANK YOU ขนาดใหญ่เต็มตาสำหรับจอทัชสกรีน */}
      <div className="relative z-10 my-auto flex w-full max-w-3xl flex-col items-center justify-center gap-6 sm:gap-8 py-2 text-center">
        <div className="flex flex-col items-center gap-3 sm:gap-4">
          <span className="rounded-full border-2 border-amber-400/50 bg-amber-500/20 px-6 sm:px-8 py-2 sm:py-2.5 font-mono text-xs sm:text-sm lg:text-base font-black tracking-widest text-amber-200 uppercase shadow-lg">
            SESSION COMPLETE • กรุณารับภาพที่ช่องรับรูป
          </span>

          <h1 className="text-6xl sm:text-7xl lg:text-8xl font-black tracking-tight text-white uppercase drop-shadow-xl">
            THANK <span className="bg-gradient-to-r from-red-500 via-amber-400 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_40px_rgba(245,158,11,0.6)]">YOU!</span>
          </h1>

          <p className="text-xl sm:text-2xl lg:text-3xl font-black text-amber-100">
            ขอบคุณที่มาใช้บริการ STUDIO BOOTH
          </p>
        </div>

        {/* แถบนับถอยหลัง + ปุ่มกลับหน้าแรกขนาดใหญ่พิเศษ */}
        <div className="flex w-full max-w-xl lg:max-w-2xl flex-col gap-4 sm:gap-5 rounded-[36px] sm:rounded-[40px] border-2 border-red-950/80 bg-zinc-950/90 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between font-mono text-sm sm:text-base lg:text-lg font-black tracking-wider uppercase">
            <span className="text-zinc-300">พร้อมรับลูกค้าท่านถัดไปใน</span>
            <span className="text-amber-400 font-mono text-xl sm:text-2xl lg:text-3xl font-black">{secondsLeft} วินาที</span>
          </div>

          <div className="h-4 sm:h-5 w-full overflow-hidden rounded-full bg-zinc-900 border border-zinc-800 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-500 transition-all duration-700 ease-linear shadow-md"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={handleFinish}
            className="mt-2 inline-flex h-16 sm:h-18 lg:h-20 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 text-xl sm:text-2xl lg:text-3xl font-black tracking-wider text-amber-100 uppercase shadow-2xl shadow-red-700/50 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-3 border-amber-300/40 touch-manipulation cursor-pointer"
          >
            แตะเพื่อกลับหน้าแรกทันที →
          </button>
        </div>
      </div>

      {/* แถบล่าง */}
      <div className="relative z-10 font-mono text-xs sm:text-sm font-bold text-zinc-500 shrink-0">
        STUDIO BOOTH • PHOTO &amp; MOTION EXPERIENCE
      </div>
    </div>
  );
}
