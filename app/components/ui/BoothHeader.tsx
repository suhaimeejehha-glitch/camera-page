import Link from "next/link";
import { FullscreenButton } from "@/app/components/ui/FullscreenButton";
import { IconAperture } from "@/app/components/ui/StudioIcons";

interface BoothHeaderProps {
  title?: string;
  backHref?: string;
  brandName?: string;
  theme?: "dark" | "light";
  currentStep?: number;
  totalSteps?: number;
}

/**
 * แถบหัวด้านบนสไตล์กว้างสะอาดตา ขนาดพอดีกับจอตู้ทัชสกรีน ไม่กินพื้นที่แนวตั้ง
 */
export function BoothHeader({
  title = "READY // STRIKE A POSE",
  backHref,
  brandName = "STUDIO BOOTH",
  theme = "dark",
  currentStep,
  totalSteps = 6,
}: BoothHeaderProps) {
  const isLight = theme === "light";

  const borderClass = isLight ? "border-amber-900/15" : "border-zinc-800";
  const backBtnClass = isLight
    ? "border-stone-300 bg-white text-stone-700 shadow-sm hover:border-red-600 hover:text-red-700"
    : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-400";
  const brandTextClass = isLight ? "text-stone-900" : "text-amber-100";
  const titleClass = isLight ? "text-stone-600" : "text-zinc-300";

  return (
    <header className="flex w-full max-w-7xl shrink-0 flex-col gap-1.5">
      <div
        className={`flex items-center justify-between gap-3 border-b pb-2 sm:pb-3 ${borderClass}`}
      >
        <div className="flex items-center gap-3 sm:gap-4">
          {backHref ? (
            <Link
              href={backHref}
              className={`inline-flex h-12 sm:h-[clamp(48px,6.2dvh,64px)] items-center justify-center rounded-full border-2 px-6 sm:px-8 text-base sm:text-lg lg:text-xl font-black tracking-wider uppercase transition active:scale-95 touch-manipulation cursor-pointer ${backBtnClass}`}
            >
              ← ย้อนกลับ
            </Link>
          ) : null}

          <div
            className={`inline-flex items-center gap-2.5 sm:gap-3 font-black tracking-wider uppercase text-sm sm:text-lg lg:text-xl ${brandTextClass}`}
          >
            <span className="inline-flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-red-700 border border-amber-400/50 text-amber-300 shadow-md shadow-red-700/40">
              <IconAperture className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="hidden sm:inline">{brandName}</span>
          </div>
        </div>

        {/* ตัวบอกขั้นตอน 1 - 6 */}
        {currentStep ? (
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {Array.from({ length: totalSteps }).map((_, index) => {
              const stepNum = index + 1;
              const isCurrent = stepNum === currentStep;
              const isDone = stepNum < currentStep;
              return (
                <div key={stepNum} className="flex items-center gap-1.5 sm:gap-2">
                  <span
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-11 items-center justify-center rounded-full font-mono text-xs sm:text-base lg:text-lg font-black transition ${
                      isCurrent
                        ? "bg-red-700 text-amber-200 border-2 border-amber-300 shadow-md shadow-red-700/50 scale-110"
                        : isDone
                        ? isLight
                          ? "border-2 border-red-300 bg-red-50 text-red-700"
                          : "border border-amber-400/60 bg-red-950/70 text-amber-300"
                        : isLight
                        ? "border-2 border-stone-200 bg-white text-stone-400"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-500"
                    }`}
                  >
                    {stepNum}
                  </span>
                  {stepNum < totalSteps ? (
                    <span
                      className={`h-0.5 sm:h-1 w-3 sm:w-5 rounded-full ${
                        isDone
                          ? "bg-amber-400"
                          : isLight
                          ? "bg-stone-200"
                          : "bg-zinc-800"
                      }`}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p
            className={`truncate px-2 text-center font-mono text-xs sm:text-sm font-black tracking-wider uppercase ${titleClass}`}
          >
            {title}
          </p>
        )}

        <FullscreenButton theme={theme} />
      </div>
    </header>
  );
}
