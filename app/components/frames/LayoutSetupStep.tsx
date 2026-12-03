"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
} from "@/app/components/ui/StudioIcons";
import { clearMotionFrames, clearSessionPhotos } from "@/lib/mediaStore";
import type { LayoutOrientation, ShotCount } from "@/types/photobooth";

const SHOT_OPTIONS: { count: ShotCount; label: string; desc: string }[] = [
  { count: 1, label: "1 ช็อต", desc: "ภาพเดี่ยว" },
  { count: 2, label: "2 ช็อต", desc: "2 แอ็กชัน" },
  { count: 3, label: "3 ช็อต", desc: "3 แอ็กชัน" },
  { count: 4, label: "4 ช็อต", desc: "4 แอ็กชัน" },
];

const ORIENTATION_OPTIONS: {
  value: LayoutOrientation;
  label: string;
  sub: string;
}[] = [
  {
    value: "vertical",
    label: "แนวตั้ง",
    sub: "VERTICAL 2×6 INCH",
  },
  {
    value: "horizontal",
    label: "แนวนอน",
    sub: "HORIZONTAL 6×2 INCH",
  },
];

function OrientationSampleIcon({ isVertical }: { isVertical: boolean }) {
  if (isVertical) {
    return (
      <svg
        viewBox="0 0 100 126"
        className="h-32 w-auto sm:h-40 lg:h-[clamp(140px,22dvh,220px)] drop-shadow-md"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="96"
          height="122"
          rx="4"
          fill="#e4e4e7"
          stroke="#27272a"
          strokeWidth="2.5"
        />
        {/* คนฝั่งซ้าย */}
        <circle cx="33" cy="60" r="11" fill="#18181b" />
        <path
          d="M14 123V94C14 82 22 75 33 75C44 75 50 82 50 94V123H14Z"
          fill="#18181b"
        />
        {/* คนฝั่งขวา */}
        <circle cx="66" cy="60" r="11" fill="#18181b" />
        <path
          d="M50 123V94C50 82 56 75 67 75C78 75 86 82 86 94V123H50Z"
          fill="#18181b"
          stroke="#e4e4e7"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 136 96"
      className="h-28 w-auto sm:h-34 lg:h-[clamp(124px,19dvh,195px)] drop-shadow-md"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="132"
        height="92"
        rx="4"
        fill="#e4e4e7"
        stroke="#27272a"
        strokeWidth="2.5"
      />
      {/* คนฝั่งซ้าย */}
      <circle cx="48" cy="36" r="12" fill="#18181b" />
      <path
        d="M22 93V74C22 59 33 52 48 52C63 52 72 59 72 74V93H22Z"
        fill="#18181b"
      />
      {/* คนฝั่งขวา */}
      <circle cx="88" cy="36" r="12" fill="#18181b" />
      <path
        d="M64 93V74C64 59 73 52 88 52C103 52 114 59 114 74V93H64Z"
        fill="#18181b"
        stroke="#e4e4e7"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function MiniLayoutIcon({
  count,
  orientation,
  active,
}: {
  count: ShotCount;
  orientation: LayoutOrientation;
  active: boolean;
}) {
  const isVertical = orientation === "vertical";
  return (
    <div
      className={`flex gap-1 rounded-lg border-2 p-1 shadow-sm transition-all ${
        active
          ? "border-red-700 bg-red-100/60 shadow-red-700/20"
          : "border-stone-200 bg-stone-100"
      } ${
        isVertical
          ? "h-16 sm:h-18 lg:h-20 w-10 sm:w-11 lg:w-12 flex-col"
          : "h-9 sm:h-10 lg:h-11 w-18 sm:w-20 lg:w-22 flex-row"
      }`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`flex-1 min-h-0 min-w-0 rounded-xs transition-colors ${
            active ? "bg-red-700" : "bg-stone-400"
          }`}
        />
      ))}
    </div>
  );
}

/**
 * รูปภาพตัวอย่างสไตล์สตูดิโอ (Minimal Editorial Silhouette + Camera Crop Marks)
 * แสดงองค์ประกอบเฟรมภาพถ่ายแบบมืออาชีพแทนภาพการ์ตูน
 */
function SamplePosePhoto({ poseIndex }: { poseIndex: number }) {
  const index = (poseIndex % 4) + 1;
  const tones = [
    { bg: "#f4f4f5", accent: "#27272a", label: "PORTRAIT 01" },
    { bg: "#ececef", accent: "#18181b", label: "PORTRAIT 02" },
    { bg: "#f1f0ee", accent: "#292524", label: "DUO SHOT 03" },
    { bg: "#e7e5e4", accent: "#1c1917", label: "CLOSE-UP 04" },
  ];
  const style = tones[index - 1];

  return (
    <svg viewBox="0 0 160 110" className="h-full w-full object-cover" aria-hidden="true">
      <rect width="160" height="110" fill={style.bg} />

      {/* ฉากหลังไฟสตูดิโอแบบนุ่ม (Softbox Vignette) */}
      <radialGradient id={`studioLight-${index}`} cx="50%" cy="38%" r="58%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#d4d4d8" stopOpacity="0.35" />
      </radialGradient>
      <rect width="160" height="110" fill={`url(#studioLight-${index})`} />

      {/* เงาบุคคลสไตล์สตูดิโอที่สมจริงตามแต่ละเฟรม */}
      {index === 3 ? (
        <g fill={style.accent} opacity="0.88">
          <circle cx="58" cy="44" r="14" />
          <path d="M24 110 C28 80 42 70 58 70 C74 70 86 80 90 110 Z" />
          <circle cx="102" cy="46" r="13.5" />
          <path d="M70 110 C74 81 86 72 102 72 C118 72 132 81 136 110 Z" stroke={style.bg} strokeWidth="2.5" />
        </g>
      ) : index === 2 ? (
        <g fill={style.accent} opacity="0.88" transform="translate(8, 0) rotate(-3, 80, 70)">
          <circle cx="80" cy="42" r="15.5" />
          <path d="M40 110 C45 78 60 68 80 68 C100 68 115 78 120 110 Z" />
        </g>
      ) : index === 4 ? (
        <g fill={style.accent} opacity="0.9">
          <circle cx="80" cy="46" r="18" />
          <path d="M32 110 C38 77 56 68 80 68 C104 68 122 77 128 110 Z" />
        </g>
      ) : (
        <g fill={style.accent} opacity="0.88">
          <circle cx="80" cy="41" r="15" />
          <path d="M42 110 C47 78 62 68 80 68 C98 68 113 78 118 110 Z" />
        </g>
      )}

      {/* เส้นมาร์กมุมกล้อง Viewfinder ของสตูดิโอ */}
      <g stroke="#52525b" strokeWidth="1.2" opacity="0.45" fill="none">
        <path d="M8 16 V8 H16" />
        <path d="M144 8 H152 V16" />
        <path d="M8 94 V102 H16" />
        <path d="M144 102 H152 V94" />
        <line x1="76" y1="55" x2="84" y2="55" />
        <line x1="80" y1="51" x2="80" y2="59" />
      </g>
    </svg>
  );
}

/**
 * ขั้นตอนตั้งค่ารูปแบบก่อนเลือกกรอบ:
 * Step 1: เลือกแนวตั้ง หรือ แนวนอน
 * Step 2: แสดงรูปแบบ 1-4 รูป ที่ปรับตามแนวที่เลือกไว้โดยอัตโนมัติ
 */
export function LayoutSetupStep() {
  const [step, setStep] = useState<"orientation" | "shots">("orientation");
  const [orientation, setOrientation] =
    useState<LayoutOrientation>("vertical");
  const [shots, setShots] = useState<ShotCount>(4);

  useEffect(() => {
    try {
      sessionStorage.removeItem("photobooth_photos");
      sessionStorage.removeItem("photobooth_drive_qr");
    } catch {
      // ข้ามถ้าลบ storage ไม่ได้
    }
    void clearMotionFrames();
    void clearSessionPhotos();
  }, []);

  const handleSelectOrientation = (nextOrientation: LayoutOrientation) => {
    setOrientation(nextOrientation);
  };

  if (step === "orientation") {
    return (
      <div className="flex min-h-0 md:h-full w-full max-w-5xl lg:max-w-6xl flex-col items-center justify-between gap-3 sm:gap-5 py-2 select-none">
        {/* หัวข้อ */}
        <div className="flex flex-col items-center gap-1.5 text-center shrink-0">
          <span className="rounded-full border border-amber-400 bg-amber-50 px-6 py-1.5 font-mono text-xs sm:text-sm lg:text-base font-black tracking-widest text-amber-900 uppercase shadow-xs">
            STEP 1 / 2
          </span>
          <h2 className="text-3xl font-black text-stone-900 sm:text-4xl lg:text-5xl tracking-tight">
            เลือกแนวกรอบภาพ
          </h2>
        </div>

        {/* ตัวเลือก 2 การ์ดใหญ่เต็มจอสัมผัส */}
        <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 max-w-4xl lg:max-w-[clamp(860px,72vw,1080px)] my-auto">
          {ORIENTATION_OPTIONS.map((opt) => {
            const isVertical = opt.value === "vertical";
            const isSelected = orientation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectOrientation(opt.value)}
                className={`group relative flex min-h-64 sm:min-h-[clamp(260px,43dvh,450px)] flex-col items-center justify-center gap-4 rounded-[32px] sm:rounded-[36px] border-3 bg-[#fffdfa] p-6 sm:p-8 text-center shadow-xl transition-all active:scale-[0.98] touch-manipulation cursor-pointer ${
                  isSelected
                    ? "border-red-700 shadow-red-700/25 ring-4 ring-amber-400/40 bg-gradient-to-b from-amber-50/50 to-white"
                    : "border-stone-200 hover:border-amber-400"
                }`}
              >
                {isSelected ? (
                  <span className="absolute -top-3.5 -right-3.5 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-red-700 border-2 border-amber-300 text-amber-300 shadow-lg ring-4 ring-white">
                    <IconCheck className="h-5 w-5 sm:h-6 sm:w-6" />
                  </span>
                ) : null}

                <div className="flex items-center justify-center">
                  <OrientationSampleIcon isVertical={isVertical} />
                </div>

                <div className="flex flex-col items-center gap-1">
                  <span
                    className={`text-3xl sm:text-4xl lg:text-5xl font-black transition ${
                      isSelected
                        ? "text-red-700"
                        : "text-stone-900 group-hover:text-red-700"
                    }`}
                  >
                    {opt.label}
                  </span>
                  <span className="font-mono text-sm sm:text-base font-black tracking-wider text-red-700 uppercase">
                    {opt.sub}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* ปุ่ม Back และ Next ด้านล่าง (แยกซ้าย-ขวาสมดุล ไม่ติดกัน) */}
        <div className="flex w-full items-center justify-between gap-4 max-w-4xl lg:max-w-[clamp(860px,72vw,1080px)] shrink-0 pt-2">
          <Link
            href="/payment"
            className="inline-flex h-16 sm:h-[clamp(66px,9dvh,94px)] min-w-[165px] sm:min-w-[clamp(200px,18vw,280px)] shrink-0 items-center justify-center gap-3 rounded-full border-3 border-stone-300 bg-white px-8 sm:px-12 text-lg sm:text-[clamp(20px,2.5dvh,28px)] font-black text-stone-700 shadow-md transition active:scale-95 hover:border-red-500 hover:text-red-700 touch-manipulation cursor-pointer"
          >
            <IconArrowLeft className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
            <span>ย้อนกลับ</span>
          </Link>

          <button
            type="button"
            onClick={() => setStep("shots")}
            className="inline-flex h-16 sm:h-[clamp(66px,9dvh,94px)] min-w-[210px] sm:min-w-[clamp(250px,24vw,360px)] shrink-0 items-center justify-center gap-3.5 rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-10 sm:px-16 text-xl sm:text-[clamp(22px,2.8dvh,32px)] font-black tracking-wide text-white shadow-xl shadow-red-700/35 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-3 border-amber-300/60 touch-manipulation cursor-pointer"
          >
            <span>ถัดไป</span>
            <IconArrowRight className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 md:h-full w-full max-w-6xl lg:max-w-7xl flex-col items-center justify-between gap-3 sm:gap-3 py-1 select-none">
      {/* หัวข้อ Step 2 */}
      <div className="flex flex-col items-center gap-1 text-center shrink-0">
        <span className="rounded-full border border-amber-400 bg-amber-50 px-5 py-1 font-mono text-xs sm:text-sm font-black tracking-widest text-amber-900 uppercase shadow-xs">
          STEP 2 / 2 • {orientation === "vertical" ? "แนวตั้ง" : "แนวนอน"}
        </span>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-stone-900 tracking-tight">
          เลือกจำนวนช็อต
        </h2>
      </div>

      {/* ตัวเลือกจำนวนรูป 1-4 + พรีวิว */}
      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-12 sm:gap-5 my-auto items-stretch">
        {/* ฝั่งซ้าย: ปุ่มเลือก 1, 2, 3, 4 ช็อต */}
        <div className="flex h-full flex-col justify-between gap-3 rounded-[32px] sm:rounded-[36px] border-2 border-stone-200 bg-[#fffdfa] p-4 sm:p-6 shadow-xl sm:col-span-7 sm:min-h-[clamp(285px,46dvh,470px)]">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs sm:text-sm font-black tracking-wider text-red-700 uppercase">
              SHOT COUNT
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5 my-auto">
            {SHOT_OPTIONS.map((opt) => {
              const active = shots === opt.count;
              return (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setShots(opt.count)}
                  className={`relative flex h-36 sm:h-[clamp(160px,26dvh,260px)] flex-col items-center justify-center gap-2 rounded-2xl border-3 p-2.5 sm:p-3 transition-all active:scale-95 touch-manipulation cursor-pointer ${
                    active
                      ? "border-red-700 bg-amber-50/90 text-red-700 shadow-lg shadow-red-700/20 ring-4 ring-amber-400/30"
                      : "border-stone-200 bg-white text-stone-700 hover:border-amber-400 shadow-sm"
                  }`}
                >
                  {active ? (
                    <span className="absolute -top-2.5 -right-2.5 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-red-700 border border-amber-300 text-amber-300 shadow-md ring-2 ring-white">
                      <IconCheck className="h-4 w-4" />
                    </span>
                  ) : null}

                  <div className="flex items-center justify-center h-16 sm:h-22 shrink-0">
                    <MiniLayoutIcon
                      count={opt.count}
                      orientation={orientation}
                      active={active}
                    />
                  </div>

                  <div className="flex flex-col items-center text-center gap-0.5">
                    <span className="text-xl sm:text-2xl lg:text-3xl font-black">
                      {opt.label}
                    </span>
                    <span className="text-xs sm:text-sm text-stone-500 font-bold line-clamp-1">
                      {opt.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ฝั่งขวา: ตัวอย่างโครงกรอบ (Preview) */}
        <div className="flex h-full flex-col items-center justify-between gap-2 rounded-[32px] sm:rounded-[36px] border-2 border-stone-200 bg-[#fffdfa] p-4 sm:p-5 shadow-xl sm:col-span-5 sm:min-h-[clamp(285px,46dvh,470px)]">
          <div className="text-center">
            <p className="font-mono text-xs sm:text-sm font-black tracking-widest text-red-700 uppercase">
              PREVIEW
            </p>
            <p className="font-black text-stone-900 text-lg sm:text-xl lg:text-2xl mt-0.5">
              {shots} ช็อต • {orientation === "vertical" ? "แนวตั้ง" : "แนวนอน"}
            </p>
          </div>

          {/* กรอบพรีวิวที่ขยายตามความสูงจอ */}
          <div className="flex h-[clamp(195px,33dvh,350px)] w-full items-center justify-center my-auto">
            <div
              className={`flex gap-2 rounded-2xl border-2 border-stone-300 bg-stone-100 p-2.5 shadow-md transition-all ${
                orientation === "vertical"
                  ? "h-full w-36 sm:w-44 lg:w-48 flex-col"
                  : "h-36 sm:h-42 lg:h-46 w-full max-w-[360px] sm:max-w-[420px] flex-row"
              }`}
            >
              {Array.from({ length: shots }).map((_, idx) => (
                <div
                  key={idx}
                  className="group relative flex-1 min-h-0 min-w-0 overflow-hidden rounded-xl border border-stone-300 bg-white shadow-xs"
                >
                  <SamplePosePhoto poseIndex={idx} />
                  <span className="absolute bottom-1 right-1 rounded-full bg-black/60 px-1.5 font-mono text-[9px] sm:text-[10px] font-bold text-white">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <span className="h-2" />
        </div>
      </div>

      {/* ปุ่ม Back และ Next ด้านล่าง (แยกซ้าย-ขวาสมดุล ไม่ติดกัน) */}
      <div className="flex w-full items-center justify-between gap-4 max-w-6xl lg:max-w-7xl shrink-0 pt-2">
        <button
          type="button"
          onClick={() => setStep("orientation")}
          className="inline-flex h-16 sm:h-[clamp(66px,9dvh,94px)] min-w-[165px] sm:min-w-[clamp(200px,18vw,280px)] shrink-0 items-center justify-center gap-3 rounded-full border-3 border-stone-300 bg-white px-8 sm:px-12 text-lg sm:text-[clamp(20px,2.5dvh,28px)] font-black text-stone-700 shadow-md transition active:scale-95 hover:border-red-500 hover:text-red-700 touch-manipulation cursor-pointer"
        >
          <IconArrowLeft className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
          <span>ย้อนกลับ</span>
        </button>

        <Link
          href={`/frames?shots=${shots}&orientation=${orientation}`}
          className="inline-flex h-16 sm:h-[clamp(66px,9dvh,94px)] min-w-[220px] sm:min-w-[clamp(260px,24vw,360px)] shrink-0 items-center justify-center gap-3.5 rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-10 sm:px-16 text-xl sm:text-[clamp(22px,2.8dvh,32px)] font-black tracking-wide text-white shadow-xl shadow-red-700/35 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-3 border-amber-300/60 touch-manipulation cursor-pointer"
        >
          <span>เลือกกรอบรูป</span>
          <IconArrowRight className="h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
        </Link>
      </div>
    </div>
  );
}
