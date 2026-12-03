// ไฟล์: app/components/payment/TouchNumpad.tsx
"use client";

import { useState } from "react";
import { IconAlert, IconCheck } from "@/app/components/ui/StudioIcons";

interface TouchNumpadProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  title: string;
  subtitle?: string;
  submitLabel?: string;
  cancelLabel?: string;
  submitColor?: "pink" | "emerald";
  isLoading?: boolean;
  errorMessage?: string | null;
  onIncomplete?: (reason?: "incomplete" | "invalid_start") => void;
}

export function formatPhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} - ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} - ${digits.slice(3, 6)} - ${digits.slice(6)}`;
}

export function TouchNumpad({
  value,
  onChange,
  onSubmit,
  onCancel,
  title,
  subtitle,
  submitLabel = "ยืนยัน",
  cancelLabel = "ข้ามไปก่อน",
  submitColor = "pink",
  isLoading = false,
  errorMessage,
  onIncomplete,
}: TouchNumpadProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const cleanDigits = value.replace(/\D/g, "");
  const startsWithZero = cleanDigits.length === 0 || cleanDigits.startsWith("0");

  const handleDigit = (digit: string) => {
    setLocalError(null);
    if (cleanDigits.length >= 10) return;
    const nextDigits = cleanDigits + digit;
    onChange(nextDigits);
    if (!nextDigits.startsWith("0")) {
      setLocalError("เบอร์ไม่ถูกต้อง (ต้องขึ้นต้นด้วยเลข 0)");
    }
  };

  const handleBackspace = () => {
    setLocalError(null);
    if (cleanDigits.length === 0) return;
    const nextDigits = cleanDigits.slice(0, -1);
    onChange(nextDigits);
    if (nextDigits.length > 0 && !nextDigits.startsWith("0")) {
      setLocalError("เบอร์ไม่ถูกต้อง (ต้องขึ้นต้นด้วยเลข 0)");
    }
  };

  const handleClear = () => {
    setLocalError(null);
    onChange("");
  };

  const triggerWarning = (reason: "incomplete" | "invalid_start") => {
    setIsShaking(true);
    try {
      if (typeof window !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([80, 50, 80]);
      }
    } catch {}
    setTimeout(() => setIsShaking(false), 500);

    const msg =
      reason === "invalid_start"
        ? "เบอร์ไม่ถูกต้อง (ต้องขึ้นต้นด้วยเลข 0)"
        : "กรอกเบอร์ไม่ครบ กรุณากรอกใหม่";
    setLocalError(msg);

    if (onIncomplete) {
      onIncomplete(reason);
    }
  };

  const handleClickSubmit = () => {
    if (isLoading) return;
    if (cleanDigits.length > 0 && !cleanDigits.startsWith("0")) {
      triggerWarning("invalid_start");
      return;
    }
    if (cleanDigits.length < 10) {
      triggerWarning("incomplete");
      return;
    }
    onSubmit();
  };

  const activeError = errorMessage || localError;

  const submitButtonClass =
    submitColor === "pink"
      ? "bg-gradient-to-r from-red-700 via-red-600 to-amber-600 shadow-red-700/30 hover:from-red-600 hover:to-amber-500 border border-amber-300/40"
      : "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/30 hover:from-emerald-400 hover:to-teal-400";

  return (
    <div className="flex w-full max-w-md sm:max-w-lg md:max-w-[clamp(520px,42vw,640px)] flex-col items-center gap-[clamp(10px,1.6dvh,18px)] rounded-[28px] sm:rounded-[32px] border-2 border-stone-200/90 bg-[#fffdfa] p-[clamp(16px,2.6dvh,32px)] shadow-2xl select-none my-auto">
      {/* ส่วนหัวข้อ */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-stone-900 tracking-tight">
          {title}
        </h2>
        {subtitle ? (
          <p className="text-xs sm:text-sm md:text-base font-semibold text-stone-600">
            {subtitle}
          </p>
        ) : null}
      </div>

      {/* ช่องแสดงเบอร์โทรขนาดใหญ่ชัดเจน พร้อมตัวนับหลัก */}
      <div className={`flex flex-col w-full gap-1 transition-transform ${isShaking ? "animate-shake" : ""}`}>
        <div
          className={`flex w-full h-15 sm:h-17 md:h-18 items-center justify-center rounded-2xl sm:rounded-3xl border-2 px-5 text-center shadow-inner transition-colors duration-200 ${
            (activeError || !startsWithZero)
              ? "border-rose-500 bg-rose-50/90 ring-4 ring-rose-200"
              : "border-amber-300 bg-amber-50/70"
          }`}
        >
          {cleanDigits.length > 0 ? (
            <span
              className={`font-mono text-3xl sm:text-4xl md:text-5xl font-black tracking-wider ${
                (activeError || !startsWithZero) ? "text-rose-700" : "text-stone-900"
              }`}
            >
              {formatPhoneNumber(cleanDigits)}
            </span>
          ) : (
            <span className="text-lg sm:text-xl md:text-2xl font-bold text-stone-400">
              เบอร์โทรศัพท์ 10 หลัก
            </span>
          )}
        </div>
        <div className="flex justify-between items-center px-2 text-xs font-mono font-bold">
          {!startsWithZero ? (
            <span className="text-rose-600 font-black flex items-center gap-1.5">
              <IconAlert className="h-4 w-4 shrink-0" />
              <span>เบอร์ไม่ถูกต้อง (ต้องขึ้นต้นด้วย 0)</span>
            </span>
          ) : activeError ? (
            <span className="text-rose-600 font-black flex items-center gap-1.5">
              <IconAlert className="h-4 w-4 shrink-0" />
              <span>{activeError}</span>
            </span>
          ) : (
            <span />
          )}
          <span
            className={
              cleanDigits.length === 10 && startsWithZero
                ? "inline-flex items-center gap-1 text-emerald-600 font-black"
                : "text-stone-400"
            }
          >
            {cleanDigits.length === 10 && startsWithZero ? (
              <>
                <IconCheck className="h-3.5 w-3.5" />
                <span>ครบ 10 หลัก</span>
              </>
            ) : (
              ""
            )}
          </span>
        </div>
      </div>

      {/* กล่องแจ้งเตือนข้อผิดพลาดภายในตัวแป้นพิมพ์ */}
      {activeError ? (
        <div className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-rose-400 bg-rose-50 px-4 py-2.5 text-center text-xs sm:text-sm md:text-base font-black text-rose-700 shadow-md">
          <IconAlert className="h-5 w-5 shrink-0" />
          <span>{activeError}</span>
        </div>
      ) : null}

      {/* แป้นพิมพ์ตัวเลขทัชสกรีน พอดีนิ้ว */}
      <div className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => handleDigit(digit)}
            className="flex h-13 sm:h-[clamp(56px,7.2dvh,76px)] items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-stone-200 bg-stone-50 text-2xl sm:text-3xl md:text-4xl font-black text-stone-800 shadow-xs transition active:scale-90 active:bg-amber-100 hover:border-red-500 hover:bg-white touch-manipulation cursor-pointer"
          >
            {digit}
          </button>
        ))}

        {/* ปุ่มล้าง */}
        <button
          type="button"
          onClick={handleClear}
          disabled={cleanDigits.length === 0}
          className="flex h-13 sm:h-[clamp(56px,7.2dvh,76px)] items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-stone-200 bg-stone-100 text-sm sm:text-base md:text-lg font-black text-stone-600 shadow-xs transition active:scale-90 disabled:opacity-30 touch-manipulation cursor-pointer"
        >
          ล้าง
        </button>

        {/* เลข 0 */}
        <button
          type="button"
          onClick={() => handleDigit("0")}
          className="flex h-13 sm:h-[clamp(56px,7.2dvh,76px)] items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-stone-200 bg-stone-50 text-2xl sm:text-3xl md:text-4xl font-black text-stone-800 shadow-xs transition active:scale-90 active:bg-amber-100 hover:border-red-500 hover:bg-white touch-manipulation cursor-pointer"
        >
          0
        </button>

        {/* ปุ่ม Backspace */}
        <button
          type="button"
          onClick={handleBackspace}
          disabled={cleanDigits.length === 0}
          className="flex h-13 sm:h-[clamp(56px,7.2dvh,76px)] items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-zinc-200 bg-rose-50 text-2xl sm:text-3xl font-black text-rose-600 shadow-xs transition active:scale-90 disabled:opacity-30 touch-manipulation cursor-pointer"
        >
          ⌫
        </button>
      </div>

      {/* ปุ่มยืนยัน และ ปุ่มข้าม */}
      <div className="flex w-full flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleClickSubmit}
          disabled={isLoading}
          className={`inline-flex h-15 sm:h-[clamp(60px,7.8dvh,82px)] w-full items-center justify-center rounded-full text-lg sm:text-xl md:text-2xl font-black tracking-wider text-white uppercase shadow-xl transition active:scale-95 disabled:opacity-50 border-2 border-white/25 touch-manipulation cursor-pointer ${submitButtonClass}`}
        >
          {isLoading ? "กำลังตรวจสอบ..." : submitLabel}
        </button>

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-13 sm:h-[clamp(52px,6.8dvh,72px)] w-full items-center justify-center rounded-full border-2 border-stone-300 bg-white px-6 text-base sm:text-lg lg:text-xl font-black text-stone-700 shadow-xs hover:border-red-400 hover:text-red-700 transition active:scale-95 text-center touch-manipulation cursor-pointer"
          >
            {cancelLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
