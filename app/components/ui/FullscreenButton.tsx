"use client";

import { useEffect, useState } from "react";
import { IconClose, IconMaximize } from "@/app/components/ui/StudioIcons";

interface FullscreenButtonProps {
  theme?: "dark" | "light";
}

/**
 * ปุ่มกดเข้า/ออกโหมดเต็มจอ (Fullscreen) สำหรับจอตู้ Photobooth
 */
export function FullscreenButton({ theme = "dark" }: FullscreenButtonProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // เบราว์เซอร์บางตัวอาจไม่อนุญาต
    }
  };

  const themeClass =
    theme === "light"
      ? "border-stone-300 bg-white text-stone-700 shadow-sm hover:border-red-600 hover:text-red-700"
      : "border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-amber-400";

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ"}
      className={`inline-flex h-11 sm:h-[clamp(48px,6dvh,64px)] items-center gap-2.5 rounded-full border-2 px-5 sm:px-7 text-sm sm:text-base lg:text-lg font-black tracking-wider uppercase transition active:scale-95 touch-manipulation cursor-pointer shadow-md ${themeClass}`}
    >
      {isFullscreen ? (
        <IconClose className="h-5 w-5 sm:h-6 sm:w-6" />
      ) : (
        <IconMaximize className="h-5 w-5 sm:h-6 sm:w-6" />
      )}
      <span className="hidden sm:inline">{isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ"}</span>
    </button>
  );
}
