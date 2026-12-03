"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconCheck } from "@/app/components/ui/StudioIcons";
import { clearMotionFrames, clearSessionPhotos } from "@/lib/mediaStore";
import type { LayoutOrientation, ShotCount } from "@/types/photobooth";

const SHOT_OPTIONS: { count: ShotCount; label: string; desc: string }[] = [
  { count: 1, label: "1 รูป", desc: "ภาพเดี่ยวเต็มใบ" },
  { count: 2, label: "2 รูป", desc: "คู่ 2 ช็อต" },
  { count: 3, label: "3 รูป", desc: "แถบ 3 ช็อต" },
  { count: 4, label: "4 รูป", desc: "แถบ 4 ช็อตยอดฮิต" },
];

const ORIENTATION_OPTIONS: {
  value: LayoutOrientation;
  label: string;
  sub: string;
  desc: string;
}[] = [
  {
    value: "vertical",
    label: "แนวตั้ง",
    sub: "Vertical Strip",
    desc: "แถบรูปแนวตั้งเรียงลงล่าง คลาสสิกยอดฮิต",
  },
  {
    value: "horizontal",
    label: "แนวนอน",
    sub: "Horizontal Strip",
    desc: "แถบรูปแนวนอนกว้าง เหมาะถ่ายหลายคน",
  },
];

function OrientationSampleIcon({ isVertical }: { isVertical: boolean }) {
  if (isVertical) {
    return (
      <svg
        viewBox="0 0 100 126"
        className="h-32 w-28 sm:h-40 sm:w-34 lg:h-44 lg:w-38 drop-shadow-md"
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
      className="h-28 w-40 sm:h-34 sm:w-48 lg:h-38 lg:w-54 drop-shadow-md"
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
            Step 1 of 2 • CHOOSE ORIENTATION
          </span>
          <h2 className="text-3xl font-black text-stone-900 sm:text-4xl lg:text-5xl tracking-tight">
            เลือกแนวกรอบที่ต้องการ
          </h2>
          <p className="text-base font-bold text-stone-600 sm:text-lg lg:text-xl">
            แตะเลือก <span className="text-red-700 font-black">แนวตั้ง</span> หรือ <span className="text-red-700 font-black">แนวนอน</span> แล้วกดปุ่มถัดไป
          </p>
        </div>

        {/* ตัวเลือก 2 การ์ดใหญ่เต็มจอสัมผัส */}
        <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 max-w-4xl lg:max-w-5xl my-auto">
          {ORIENTATION_OPTIONS.map((opt) => {
            const isVertical = opt.value === "vertical";
            const isSelected = orientation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectOrientation(opt.value)}
                className={`group relative flex min-h-64 sm:min-h-76 lg:min-h-84 flex-col items-center justify-center gap-4 rounded-[32px] sm:rounded-[36px] border-3 bg-[#fffdfa] p-6 sm:p-8 text-center shadow-xl transition-all active:scale-[0.98] touch-manipulation cursor-pointer ${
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

                <div className="flex h-32 sm:h-38 lg:h-44 items-center justify-center">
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
                  <span className="mt-1 text-sm sm:text-base lg:text-lg text-stone-500 font-semibold max-w-xs">
                    {opt.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* ปุ่ม Back และ Next ด้านล่าง */}
        <div className="flex w-full items-center justify-between gap-4 max-w-4xl lg:max-w-5xl shrink-0 pt-2">
          <Link
            href="/payment"
            className="inline-flex h-16 sm:h-18 lg:h-20 w-40 sm:w-48 items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-stone-300 bg-white px-6 text-lg sm:text-xl font-black tracking-wider text-stone-700 uppercase shadow-md transition active:scale-95 hover:border-red-600 hover:text-red-700 touch-manipulation cursor-pointer"
          >
            ← BACK
          </Link>

          <button
            type="button"
            onClick={() => setStep("shots")}
            className="inline-flex h-16 sm:h-18 lg:h-20 flex-1 items-center justify-center rounded-2xl sm:rounded-3xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-8 text-xl sm:text-2xl lg:text-3xl font-black tracking-wider text-white uppercase shadow-xl shadow-red-700/30 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-2 border-amber-300/50 touch-manipulation cursor-pointer"
          >
            ไปเลือกจำนวนรูป • NEXT →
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
          Step 2 of 2 • {orientation === "vertical" ? "แนวตั้ง (Vertical)" : "แนวนอน (Horizontal)"}
        </span>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-stone-900 tracking-tight">
          เลือกจำนวนรูป ({orientation === "vertical" ? "แนวตั้ง" : "แนวนอน"})
        </h2>
        <p className="text-sm sm:text-base font-bold text-stone-600">
          แตะเลือกจำนวนช็อตที่ต้องการถ่าย 1-4 รูป แล้วกดปุ่มถัดไป
        </p>
      </div>

      {/* ตัวเลือกจำนวนรูป 1-4 + พรีวิว ล็อกความสูงพอดีจอทัชสกรีน ไม่ขยับ ไม่ล้น */}
      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-12 sm:gap-5 my-auto items-stretch">
        {/* ฝั่งซ้าย: ปุ่มเลือก 1, 2, 3, 4 รูป */}
        <div className="flex flex-col justify-between gap-3 rounded-[32px] sm:rounded-[36px] border-2 border-stone-200 bg-[#fffdfa] p-4 sm:p-5 shadow-xl sm:col-span-7">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs sm:text-sm font-black tracking-wider text-red-700 uppercase">
              SHOT COUNT • เลือกจำนวนรูป
            </p>
            <span className="text-xs font-bold text-stone-400">
              เลือกได้ 1 รูปแบบ
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 my-auto">
            {SHOT_OPTIONS.map((opt) => {
              const active = shots === opt.count;
              return (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setShots(opt.count)}
                  className={`relative flex h-36 sm:h-42 lg:h-46 flex-col items-center justify-center gap-2 rounded-2xl border-3 p-2.5 sm:p-3 transition-all active:scale-95 touch-manipulation cursor-pointer ${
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

                  <div className="flex items-center justify-center h-16 sm:h-20 shrink-0">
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
                    <span className="text-[11px] sm:text-xs text-stone-500 font-bold line-clamp-1">
                      {opt.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <p className="text-center text-xs font-semibold text-stone-400">
            แตะที่การ์ดเพื่อดูการจัดวางใน Layout Preview
          </p>
        </div>

        {/* ฝั่งขวา: ตัวอย่างโครงกรอบ (Preview) - ความสูงตายตัว 100% ไม่ว่าเลือกกี่รูปจะไม่ขยับ */}
        <div className="flex flex-col items-center justify-between gap-2 rounded-[32px] sm:rounded-[36px] border-2 border-stone-200 bg-[#fffdfa] p-4 sm:p-5 shadow-xl sm:col-span-5">
          <div className="text-center">
            <p className="font-mono text-xs sm:text-sm font-black tracking-widest text-red-700 uppercase">
              LAYOUT PREVIEW
            </p>
            <p className="font-black text-stone-900 text-lg sm:text-xl lg:text-2xl mt-0.5">
              {shots} รูป • {orientation === "vertical" ? "แนวตั้ง" : "แนวนอน"}
            </p>
          </div>

          {/* กรอบพรีวิวที่ล็อกความสูงคงที่ ไม่ขยายเมื่อเลือก 4 รูป */}
          <div className="flex h-[210px] sm:h-[240px] lg:h-[260px] w-full items-center justify-center">
            <div
              className={`flex gap-2 rounded-2xl border-2 border-stone-300 bg-stone-100 p-2.5 shadow-md transition-all ${
                orientation === "vertical"
                  ? "h-full w-36 sm:w-40 lg:w-44 flex-col"
                  : "h-36 sm:h-40 w-full max-w-[360px] sm:max-w-[420px] flex-row"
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

          <p className="text-xs sm:text-sm text-stone-500 font-bold text-center">
            ตัวอย่างการจัดวางภาพ {shots} ช็อตในกรอบ
          </p>
        </div>
      </div>

      {/* ปุ่ม Back และ Next ด้านล่าง - ล็อกตำแหน่งไม่ตกจอ */}
      <div className="flex w-full items-center justify-between gap-4 max-w-6xl lg:max-w-7xl shrink-0 pt-1">
        <button
          type="button"
          onClick={() => setStep("orientation")}
          className="inline-flex h-16 sm:h-18 lg:h-20 w-40 sm:w-48 lg:w-52 items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-stone-300 bg-white px-6 text-lg sm:text-xl lg:text-2xl font-black tracking-wider text-stone-700 uppercase shadow-md transition active:scale-95 hover:border-red-600 hover:text-red-700 touch-manipulation cursor-pointer"
        >
          ← BACK
        </button>

        <Link
          href={`/frames?shots=${shots}&orientation=${orientation}`}
          className="inline-flex h-16 sm:h-18 lg:h-20 flex-1 items-center justify-center rounded-2xl sm:rounded-3xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-8 text-xl sm:text-2xl lg:text-3xl font-black tracking-wider text-white uppercase shadow-xl shadow-red-700/30 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-2 border-amber-300/50 touch-manipulation cursor-pointer"
        >
          ไปเลือกธีมกรอบรูป • NEXT →
        </Link>
      </div>
    </div>
  );
}
