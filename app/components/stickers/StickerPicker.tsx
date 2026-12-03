"use client";

import { IconCheck, IconNoOverlay } from "@/app/components/ui/StudioIcons";
import type { StickerTheme } from "@/lib/stickers";

interface StickerPickerProps {
  themes: StickerTheme[];
  activeThemeId: string;
  onSelectTheme: (themeId: string) => void;
}

/**
 * แผงเลือกธีมสติกเกอร์สำเร็จรูป (1-Tap Preset Decorative Themes)
 * ออกแบบปุ่มขนาดใหญ่สำหรับจอทัชสกรีนตู้ Kiosk แตะเพียงครั้งเดียว ตกแต่งให้อัตโนมัติทั้งแผ่น
 */
export function StickerPicker({
  themes,
  activeThemeId,
  onSelectTheme,
}: StickerPickerProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 select-none">
      {themes.map((theme) => {
        const isActive = activeThemeId === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => onSelectTheme(theme.id)}
            className={`group relative flex min-h-18 sm:min-h-[clamp(74px,9.5dvh,96px)] w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 sm:px-3.5 sm:py-3 text-left transition-all duration-150 active:scale-[0.97] touch-manipulation cursor-pointer ${
              isActive
                ? "border-amber-400 bg-gradient-to-br from-red-950/95 via-red-900/65 to-zinc-900 text-white shadow-[0_0_20px_rgba(245,158,11,0.35)] ring-2 ring-amber-300/40"
                : "border-zinc-800 bg-zinc-950/80 text-zinc-200 hover:border-zinc-600 hover:bg-zinc-900"
            }`}
          >
            {/* ไอคอนสติกเกอร์ฝั่งซ้าย */}
            {theme.previewIcons.length > 0 ? (
              <span className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-900 p-2 shadow-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={theme.previewIcons[0]}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </span>
            ) : (
              <span className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-900 text-zinc-400">
                <IconNoOverlay className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
            )}

            {/* ชื่อธีม + สถานะฝั่งขวา */}
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`truncate text-sm sm:text-base font-black tracking-tight ${
                    isActive ? "text-amber-300" : "text-white"
                  }`}
                >
                  {theme.thaiName}
                </span>

                {isActive ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-zinc-950 shadow-xs">
                    <IconCheck className="h-3.5 w-3.5" />
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="truncate font-mono text-[11px] sm:text-xs text-zinc-400">
                  {theme.name}
                </span>
                {theme.badge ? (
                  <span className="shrink-0 rounded-full bg-red-600/90 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200 leading-none">
                    {theme.badge}
                  </span>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
