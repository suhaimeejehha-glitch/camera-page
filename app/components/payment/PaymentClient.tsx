// ไฟล์: app/components/payment/PaymentClient.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconCamera,
  IconCheck,
  IconCrown,
  IconGift,
  IconShieldCheck,
} from "@/app/components/ui/StudioIcons";
import { TouchNumpad, formatPhoneNumber } from "./TouchNumpad";
import { StampCardView } from "./StampCardView";
import {
  addMemberPoint,
  getMemberPoints,
  setTestMemberPoints,
  type MemberPointsData,
} from "@/lib/pointsStore";

const SESSION_PRICE = 190;
const PAYMENT_TIMEOUT_SECONDS = 300; // 5 นาที
/** รูป QR PromptPay */
const PROMPTPAY_QR_SRC = "/images/promptpay-qr.jpg";

type PaymentStep =
  | "summary"
  | "qr"
  | "points_prompt"
  | "stamp_card"
  | "redeem_numpad"
  | "redeem_success";

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PaymentClient() {
  const router = useRouter();
  const [step, setStep] = useState<PaymentStep>("summary");
  const [secondsLeft, setSecondsLeft] = useState(PAYMENT_TIMEOUT_SECONDS);
  const [isChecking, setIsChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // ข้อมูลสมาชิกที่กำลังสะสมหรือแลกแต้ม
  const [phoneInput, setPhoneInput] = useState("");
  const [redeemPhoneInput, setRedeemPhoneInput] = useState("");
  const [memberData, setMemberData] = useState<MemberPointsData | null>(null);
  const [pointsAlert, setPointsAlert] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [redeemAlert, setRedeemAlert] = useState<{
    title: string;
    message: string;
    points?: number | null;
  } | null>(null);
  const [isSubmittingPoints, setIsSubmittingPoints] = useState(false);

  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (step !== "qr") return;

    const intervalId = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [step]);

  useEffect(() => {
    return () => {
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
    };
  }, []);

  const handleOpenQr = () => {
    setSecondsLeft(PAYMENT_TIMEOUT_SECONDS);
    setStatusMessage(null);
    setIsChecking(false);
    setStep("qr");
  };

  // จำลองการตรวจสอบยอดเงิน PromptPay
  const handleCheckPayment = () => {
    if (isChecking || secondsLeft === 0) return;
    setIsChecking(true);
    setStatusMessage("กำลังตรวจสอบยอดเงิน PromptPay...");

    checkTimerRef.current = setTimeout(() => {
      setIsChecking(false);
      // เมื่อชำระสำเร็จ -> เด้งไปหน้ากดเบอร์สะสมแต้มทันที!
      setPhoneInput("");
      setStep("points_prompt");
    }, 800);
  };

  // กดยืนยันเบอร์เพื่อสะสมแต้ม
  const handleEarnPoints = async () => {
    const clean = phoneInput.replace(/\D/g, "");
    if (clean.length > 0 && !clean.startsWith("0")) {
      setPointsAlert({
        title: "เบอร์ไม่ถูกต้อง",
        message: "เบอร์โทรศัพท์ต้องขึ้นต้นด้วยเลข 0 เท่านั้น กรุณากรอกใหม่",
      });
      return;
    }
    if (clean.length < 10) {
      setPointsAlert({
        title: "กรอกเบอร์ไม่ครบ",
        message: "กรุณากรอกเบอร์โทรศัพท์ใหม่ให้ครบ 10 หลัก",
      });
      return;
    }
    if (isSubmittingPoints) return;
    setIsSubmittingPoints(true);
    setPointsAlert(null);
    try {
      const result = await addMemberPoint(clean);
      setMemberData(result.data);
      setStep("stamp_card");
    } finally {
      setIsSubmittingPoints(false);
    }
  };

  // แตะข้ามการสะสมแต้ม -> ไปหน้าเลือกกรอบทันที
  const handleSkipPoints = () => {
    router.replace("/setup");
  };

  // ทดสอบปรับแต้มเป็น 10 หรือ 1 ในโหมดทดสอบ
  const handleSetTestPoints = async (points: number) => {
    if (!memberData) return;
    const updated = await setTestMemberPoints(memberData.phone, points);
    setMemberData({ ...updated });
  };

  // ตรวจสอบและใช้สิทธิ์ถ่ายฟรี (Hold สิทธิ์ไว้ก่อน ยังไม่ตัดแต้มจริงจนกว่าจะสั่งพิมพ์สำเร็จ)
  const handleRedeemCheck = async () => {
    const clean = redeemPhoneInput.replace(/\D/g, "");
    if (clean.length > 0 && !clean.startsWith("0")) {
      setRedeemAlert({
        title: "เบอร์ไม่ถูกต้อง",
        message: "เบอร์โทรศัพท์ต้องขึ้นต้นด้วยเลข 0 เท่านั้น กรุณากรอกใหม่",
        points: null,
      });
      return;
    }
    if (clean.length < 10) {
      setRedeemAlert({
        title: "กรอกเบอร์ไม่ครบ",
        message: "กรุณากรอกเบอร์โทรศัพท์ใหม่ให้ครบ 10 หลัก",
        points: null,
      });
      return;
    }
    if (isSubmittingPoints) return;
    setIsSubmittingPoints(true);
    setRedeemAlert(null);
    try {
      const member = await getMemberPoints(clean);
      if (member.points >= 10) {
        // บันทึกเบอร์ที่ขอใช้สิทธิ์ไว้ใน sessionStorage (จะหักแต้มจริงเมื่อถึงขั้นตอนสั่งพิมพ์)
        try {
          sessionStorage.setItem("photobooth_pending_redeem", clean);
        } catch {}
        setMemberData(member);
        setStep("redeem_success");
      } else {
        setRedeemAlert({
          title: "แต้มสะสมยังไม่ครบ 10 แต้ม",
          message: `เบอร์ ${formatPhoneNumber(clean)} มีแต้มสะสมปัจจุบัน ${member.points}/10 แต้ม (ต้องสะสมครบ 10 แต้มเพื่อแลกสิทธิ์ถ่ายฟรี 1 ครั้ง)`,
          points: member.points,
        });
      }
    } finally {
      setIsSubmittingPoints(false);
    }
  };

  // ==========================================
  // STEP: แลกสิทธิ์ถ่ายฟรีสำเร็จ (ไม่ต้องจ่ายเงิน)
  // ==========================================
  if (step === "redeem_success" && memberData) {
    return (
      <div className="flex w-full max-w-xl sm:max-w-2xl flex-col items-center gap-6 sm:gap-8 rounded-3xl sm:rounded-[32px] border-2 border-emerald-300 bg-white p-8 sm:p-12 text-center shadow-2xl my-auto">
        <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-3xl border-4 border-emerald-400 bg-emerald-50 text-emerald-600 shadow-md">
          <IconCrown className="h-14 w-14 sm:h-16 sm:w-16" />
        </div>
        <div className="flex flex-col gap-3">
          <span className="self-center rounded-full bg-emerald-100 px-5 py-1.5 text-sm sm:text-base font-black text-emerald-800">
            {memberData.phone}
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-emerald-600">
            ใช้สิทธิ์ถ่ายฟรีสำเร็จ
          </h2>
          <p className="text-base sm:text-xl font-bold text-zinc-700">
            แลกรับสิทธิ์ 1 ครั้ง ({memberData.points}/10 แต้ม)
          </p>
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-800">
            <IconShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>หัก 10 แต้มเมื่อกดสั่งพิมพ์รูป</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.replace("/setup")}
          className="inline-flex h-16 sm:h-20 w-full items-center justify-center rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-10 text-xl sm:text-2xl font-black text-white uppercase shadow-xl shadow-emerald-500/30 transition active:scale-95 hover:from-emerald-400 hover:to-teal-400 border-2 border-white/20 touch-manipulation cursor-pointer"
        >
          เลือกกรอบรูป →
        </button>
      </div>
    );
  }

  // ==========================================
  // STEP: แป้นกดเบอร์เพื่อแลกสิทธิ์ถ่ายฟรี
  // ==========================================
  if (step === "redeem_numpad") {
    return (
      <div className="relative flex w-full flex-col items-center justify-center my-auto">
        <TouchNumpad
          value={redeemPhoneInput}
          onChange={(val) => {
            setRedeemPhoneInput(val);
            if (redeemAlert) setRedeemAlert(null);
          }}
          onSubmit={handleRedeemCheck}
          onCancel={() => {
            setRedeemAlert(null);
            setStep("summary");
          }}
          title="แลกสิทธิ์ถ่ายฟรี"
          subtitle="กรอกเบอร์โทรศัพท์สมาชิก (ครบ 10 แต้ม)"
          submitLabel="ยืนยันใช้สิทธิ์"
          cancelLabel="← ย้อนกลับ"
          submitColor="emerald"
          isLoading={isSubmittingPoints}
          onIncomplete={(reason) => {
            const clean = redeemPhoneInput.replace(/\D/g, "");
            if ((clean.length > 0 && !clean.startsWith("0")) || reason === "invalid_start") {
              setRedeemAlert({
                title: "เบอร์ไม่ถูกต้อง",
                message: "เบอร์โทรศัพท์ต้องขึ้นต้นด้วยเลข 0 เท่านั้น กรุณากรอกใหม่",
                points: null,
              });
              return;
            }
            setRedeemAlert({
              title: "กรอกเบอร์ไม่ครบ",
              message: "กรุณากรอกเบอร์โทรศัพท์ใหม่ให้ครบ 10 หลัก",
              points: null,
            });
          }}
        />

        {/* Modal Popup แจ้งเตือนเมื่อกรอกเบอร์ไม่ครบ หรือ แต้มสะสมยังไม่ครบ 10 แต้ม */}
        {redeemAlert ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm select-none">
            <div className="flex w-full max-w-md sm:max-w-lg flex-col items-center gap-5 rounded-[32px] border-2 border-rose-200 bg-white p-7 sm:p-9 text-center shadow-2xl">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl border-4 border-rose-200 bg-rose-50 text-rose-600 shadow-sm">
                <IconAlert className="h-10 w-10" />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">
                  {redeemAlert.title}
                </h3>
                <p className="text-base sm:text-lg font-bold text-zinc-600 leading-relaxed">
                  {redeemAlert.message}
                </p>
                {redeemAlert.points !== null && redeemAlert.points !== undefined ? (
                  <div className="mt-2 inline-flex items-center justify-center gap-2 self-center rounded-full bg-rose-50 px-5 py-2 font-mono text-base font-black text-rose-600 border border-rose-200">
                    แต้มสะสม: {redeemAlert.points}/10 แต้ม
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setRedeemAlert(null)}
                className="inline-flex h-15 sm:h-16 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-8 text-xl font-black text-white shadow-lg shadow-red-700/30 transition active:scale-95 hover:from-red-600 hover:to-amber-500 cursor-pointer touch-manipulation border border-amber-300/40"
              >
                ตกลง / ลองเบอร์อื่น
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ==========================================
  // STEP: แสดงการ์ดสแตมป์ 10 ดวงหลังสะสมแต้ม
  // ==========================================
  if (step === "stamp_card" && memberData) {
    return (
      <StampCardView
        memberData={memberData}
        newlyAdded={true}
        onProceed={() => router.replace("/setup")}
        onSetTestPoints={
          process.env.NODE_ENV !== "production" ? handleSetTestPoints : undefined
        }
      />
    );
  }

  // ==========================================
  // STEP: แป้นกดเบอร์สะสมแต้ม (หลังสแกนจ่ายเงินสำเร็จ)
  // ==========================================
  if (step === "points_prompt") {
    return (
      <div className="relative flex w-full flex-col items-center gap-3.5 my-auto">
        <div className="inline-flex items-center gap-2.5 rounded-full border-2 border-emerald-400 bg-emerald-50 px-6 py-2 text-sm sm:text-base font-black text-emerald-700 shadow-sm">
          <IconCheck className="h-5 w-5 text-emerald-600" />
          <span>ชำระเงินสำเร็จ ฿{SESSION_PRICE}</span>
        </div>

        <TouchNumpad
          value={phoneInput}
          onChange={(val) => {
            setPhoneInput(val);
            if (pointsAlert) setPointsAlert(null);
          }}
          onSubmit={handleEarnPoints}
          onCancel={handleSkipPoints}
          title="สะสมแต้มสมาชิก"
          subtitle="กรอกเบอร์รับ 1 แต้ม • ครบ 10 ฟรี 1 ครั้ง"
          submitLabel="สะสมแต้ม"
          cancelLabel="ข้ามขั้นตอนนี้ →"
          submitColor="pink"
          isLoading={isSubmittingPoints}
          onIncomplete={(reason) => {
            const clean = phoneInput.replace(/\D/g, "");
            if ((clean.length > 0 && !clean.startsWith("0")) || reason === "invalid_start") {
              setPointsAlert({
                title: "เบอร์ไม่ถูกต้อง",
                message: "เบอร์โทรศัพท์ต้องขึ้นต้นด้วยเลข 0 เท่านั้น กรุณากรอกใหม่",
              });
              return;
            }
            setPointsAlert({
              title: "กรอกเบอร์ไม่ครบ",
              message: "กรุณากรอกเบอร์โทรศัพท์ใหม่ให้ครบ 10 หลัก",
            });
          }}
        />

        {/* Modal Popup แจ้งเตือนเมื่อกรอกเบอร์ไม่ครบในขั้นตอนสะสมแต้ม */}
        {pointsAlert ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm select-none animate-in fade-in duration-200">
            <div className="flex w-full max-w-md sm:max-w-lg flex-col items-center gap-5 rounded-[32px] border-2 border-amber-300 bg-white p-7 sm:p-9 text-center shadow-2xl animate-shake">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl border-4 border-amber-200 bg-amber-50 text-amber-600 shadow-sm">
                <IconAlert className="h-10 w-10" />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
                  {pointsAlert.title}
                </h3>
                <p className="text-base sm:text-lg font-bold text-stone-600 leading-relaxed">
                  {pointsAlert.message}
                </p>
              </div>
              <div className="flex flex-col w-full gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPhoneInput("");
                    setPointsAlert(null);
                  }}
                  className="inline-flex h-15 sm:h-16 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-8 text-xl font-black text-white shadow-lg shadow-red-700/30 transition active:scale-95 hover:from-red-600 hover:to-amber-500 cursor-pointer touch-manipulation border border-amber-300/40"
                >
                  กรอกใหม่
                </button>
                <button
                  type="button"
                  onClick={handleSkipPoints}
                  className="inline-flex h-14 sm:h-15 w-full items-center justify-center rounded-2xl border-2 border-stone-300 bg-stone-50 text-base sm:text-lg font-black text-stone-700 hover:border-red-400 hover:text-red-700 transition text-center touch-manipulation cursor-pointer"
                >
                  ข้ามขั้นตอนนี้ →
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ==========================================
  // STEP: สรุปรายการชำระเงิน (Summary)
  // ==========================================
  if (step === "summary") {
    return (
      <div className="flex w-full max-w-2xl lg:max-w-[clamp(720px,54vw,860px)] flex-col gap-[clamp(12px,2dvh,24px)] rounded-[28px] sm:rounded-[36px] border-2 border-red-200/80 bg-[#fffdfa] p-[clamp(16px,2.8dvh,38px)] shadow-[0_20px_70px_-15px_rgba(185,28,28,0.14)] my-auto select-none">
        {/* ส่วนหัวการ์ด */}
        <div className="flex items-center justify-between border-b-2 border-amber-900/10 pb-[clamp(10px,1.6dvh,20px)]">
          <div>
            <p className="font-mono text-xs sm:text-sm font-black tracking-widest text-red-700 uppercase">
              CHECKOUT
            </p>
            <h2 className="mt-0.5 text-2xl sm:text-3xl lg:text-4xl font-black text-stone-900 tracking-tight">
              สรุปยอดชำระ
            </h2>
          </div>
          <span className="rounded-full border-2 border-amber-400 bg-amber-50 px-5 py-1.5 font-mono text-xs sm:text-sm lg:text-base font-black text-amber-900 uppercase shadow-xs">
            PromptPay
          </span>
        </div>

        {/* รายละเอียดแพ็กเกจ */}
        <div className="flex flex-col gap-[clamp(10px,1.6dvh,18px)] rounded-3xl bg-[#faf6f0] p-[clamp(16px,2.4dvh,28px)] border-2 border-stone-200">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2.5 text-xl sm:text-2xl lg:text-3xl font-black text-stone-900">
              <IconCamera className="h-7 w-7 sm:h-8 sm:w-8 text-red-700 shrink-0" />
              <span>Studio Photobooth</span>
            </span>
            <span className="font-mono text-2xl sm:text-3xl lg:text-4xl font-black text-red-700">
              ฿{SESSION_PRICE}
            </span>
          </div>

          <div className="flex flex-col gap-[clamp(6px,1dvh,12px)] text-sm sm:text-base lg:text-lg font-bold text-stone-700">
            <div className="flex items-center gap-2.5">
              <IconCheck className="h-5 w-5 text-red-700 shrink-0" />
              <span>ถ่ายภาพ 1–4 ช็อต (แนวตั้ง / แนวนอน)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <IconCheck className="h-5 w-5 text-red-700 shrink-0" />
              <span>พิมพ์ภาพคู่ 2 แถบ (4×6 นิ้ว)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <IconCheck className="h-5 w-5 text-red-700 shrink-0" />
              <span>ไฟล์ภาพ &amp; วิดีโอ MP4 ผ่าน QR Code</span>
            </div>
          </div>

          <div className="mt-1 flex items-baseline justify-between border-t-2 border-amber-900/15 pt-[clamp(10px,1.6dvh,18px)]">
            <span className="text-lg sm:text-xl lg:text-2xl font-black text-stone-800">
              ยอดชำระทั้งหมด
            </span>
            <span className="font-mono text-3xl sm:text-4xl lg:text-5xl font-black text-red-700 drop-shadow-xs">
              ฿{SESSION_PRICE}.00
            </span>
          </div>
        </div>

        {/* แถบกดใช้สิทธิ์ถ่ายฟรี */}
        <div className="flex items-center justify-between gap-4 rounded-3xl border-2 border-dashed border-amber-400 bg-amber-50/80 p-[clamp(12px,1.8dvh,22px)] shadow-xs">
          <div className="flex items-center gap-3.5 text-left">
            <span className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-red-700 border border-amber-400/50 text-amber-300 shadow-md shadow-red-700/25">
              <IconGift className="h-6 w-6 sm:h-7 sm:w-7" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm sm:text-base lg:text-lg font-black text-stone-900">
                สมาชิกครบ 10 แต้ม
              </span>
              <span className="text-xs sm:text-sm text-stone-600 font-semibold">
                ใช้สิทธิ์ถ่ายฟรี 1 ครั้ง
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setRedeemPhoneInput("");
              setRedeemAlert(null);
              setStep("redeem_numpad");
            }}
            className="inline-flex h-14 sm:h-[clamp(56px,7.2dvh,74px)] shrink-0 items-center justify-center rounded-full bg-red-700 px-7 sm:px-10 text-base sm:text-lg lg:text-xl font-black text-amber-100 shadow-md shadow-red-700/30 transition active:scale-95 hover:bg-red-800 border-2 border-amber-300/40 touch-manipulation cursor-pointer"
          >
            แลกสิทธิ์ฟรี →
          </button>
        </div>

        {/* ปุ่ม Back และ ปุ่มชำระเงิน (แยกซ้าย-ขวาสมดุล ไม่ติดกัน) */}
        <div className="flex w-full items-center justify-between gap-4 sm:gap-6 pt-1">
          <Link
            href="/"
            className="inline-flex h-15 sm:h-[clamp(62px,8.2dvh,86px)] min-w-[140px] sm:min-w-[clamp(170px,15vw,240px)] shrink-0 items-center justify-center gap-2.5 rounded-full border-3 border-stone-300 bg-white px-7 sm:px-10 text-base sm:text-[clamp(19px,2.3dvh,26px)] font-black text-stone-700 shadow-sm transition active:scale-95 hover:border-red-500 hover:text-red-700 touch-manipulation cursor-pointer"
          >
            <IconArrowLeft className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
            <span>ย้อนกลับ</span>
          </Link>

          <button
            type="button"
            onClick={handleOpenQr}
            className="inline-flex h-16 sm:h-[clamp(64px,8.5dvh,90px)] min-w-[200px] sm:min-w-[clamp(240px,22vw,340px)] shrink-0 items-center justify-center gap-3 rounded-full bg-gradient-to-r from-red-700 via-red-600 to-amber-600 px-8 sm:px-14 text-lg sm:text-[clamp(21px,2.6dvh,30px)] font-black tracking-wide text-white shadow-xl shadow-red-700/35 transition active:scale-95 hover:from-red-600 hover:to-amber-500 border-3 border-amber-300/60 touch-manipulation cursor-pointer"
          >
            <span>ชำระเงิน ฿{SESSION_PRICE}</span>
            <IconArrowRight className="h-5 w-5 sm:h-7 sm:w-7 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // STEP: หน้าสแกน QR Code PromptPay (QR Step)
  // ==========================================
  const isExpired = secondsLeft === 0;

  return (
    <div className="flex w-full max-w-xl sm:max-w-[clamp(560px,46vw,700px)] flex-col items-center gap-[clamp(12px,2dvh,22px)] rounded-[28px] sm:rounded-[36px] border-2 border-red-200/80 bg-[#fffdfa] p-[clamp(16px,2.8dvh,36px)] shadow-[0_20px_70px_-15px_rgba(185,28,28,0.14)] my-auto select-none">
      {/* ส่วนหัวการ์ด (แนวตั้ง) */}
      <div className="flex w-full items-center justify-between border-b-2 border-amber-900/10 pb-2.5 sm:pb-3">
        <div>
          <p className="font-mono text-xs sm:text-sm font-black tracking-widest text-red-700 uppercase">
            PROMPTPAY QR
          </p>
          <h2 className="mt-0.5 text-2xl sm:text-3xl lg:text-4xl font-black text-stone-900 tracking-tight">
            สแกนเพื่อชำระเงิน
          </h2>
        </div>
        <span className="rounded-full border-2 border-amber-400 bg-amber-50 px-4 py-1.5 font-mono text-xs sm:text-sm lg:text-base font-black text-amber-900 uppercase shadow-xs">
          ฿{SESSION_PRICE}.00
        </span>
      </div>

      {/* รูปภาพ QR Code */}
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl sm:rounded-3xl border-2 border-stone-200 bg-[#faf6f0] p-[clamp(12px,2dvh,22px)] text-center shadow-inner w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={PROMPTPAY_QR_SRC}
          alt="PromptPay QR Code"
          className="h-[clamp(185px,28dvh,300px)] w-[clamp(185px,28dvh,300px)] rounded-2xl object-contain shadow-xs bg-white p-2 border-2 border-stone-200"
        />

        <p className="font-mono text-xs sm:text-sm font-bold text-stone-600">
          สแกนผ่านแอปธนาคาร
        </p>
      </div>

      {/* แถบสรุปยอดชำระ และเวลานับถอยหลัง */}
      <div className="flex w-full items-center justify-between rounded-2xl border-2 border-amber-300/80 bg-gradient-to-r from-amber-50 via-white to-amber-50 p-3.5 sm:p-4">
        <div className="flex flex-col text-left">
          <span className="text-xs sm:text-sm font-bold text-stone-500 uppercase">
            ยอดชำระ
          </span>
          <span className="font-mono text-3xl sm:text-4xl font-black text-red-700">
            ฿{SESSION_PRICE}.00
          </span>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 border border-stone-200 shadow-xs">
          <span
            className={`h-3 w-3 rounded-full ${
              isExpired
                ? "bg-rose-500"
                : isChecking
                ? "animate-ping bg-amber-400"
                : "animate-pulse bg-red-600"
            }`}
          />
          <span className="font-mono text-xs sm:text-sm font-bold text-stone-700">
            {isExpired
              ? "QR หมดอายุ"
              : statusMessage ?? "เหลือเวลา "}
            {!isExpired && !statusMessage ? (
              <span className="text-red-700 font-black">{formatTime(secondsLeft)}</span>
            ) : null}
          </span>
        </div>
      </div>

      {/* ปุ่ม Back และ ปุ่มยืนยัน (แยกซ้าย-ขวาสมดุล ไม่ติดกัน) */}
      <div className="flex w-full items-center justify-between gap-4 pt-1">
        <button
          type="button"
          onClick={() => setStep("summary")}
          disabled={isChecking}
          className="inline-flex h-15 sm:h-[clamp(62px,8.2dvh,86px)] min-w-[140px] sm:min-w-[clamp(165px,14vw,220px)] shrink-0 items-center justify-center gap-2.5 rounded-full border-3 border-stone-300 bg-white px-6 sm:px-9 text-base sm:text-[clamp(18px,2.2dvh,25px)] font-black text-stone-700 shadow-sm transition active:scale-95 hover:border-red-500 hover:text-red-700 disabled:opacity-50 touch-manipulation cursor-pointer"
        >
          <IconArrowLeft className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
          <span>ย้อนกลับ</span>
        </button>

        {isExpired ? (
          <button
            type="button"
            onClick={handleOpenQr}
            className="inline-flex h-16 sm:h-[clamp(64px,8.5dvh,90px)] shrink-0 items-center justify-center rounded-full bg-red-700 px-8 sm:px-12 text-lg sm:text-[clamp(20px,2.4dvh,28px)] font-black tracking-wide text-white shadow-xl shadow-red-700/30 transition active:scale-95 hover:bg-red-800 touch-manipulation cursor-pointer border-3 border-amber-300/50"
          >
            สร้าง QR ใหม่
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCheckPayment}
            disabled={isChecking}
            className="inline-flex h-16 sm:h-[clamp(64px,8.5dvh,90px)] shrink-0 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 px-7 sm:px-11 text-base sm:text-[clamp(19px,2.3dvh,27px)] font-black tracking-wide text-white shadow-xl shadow-emerald-600/35 transition active:scale-95 hover:from-emerald-500 hover:to-teal-500 disabled:cursor-not-allowed disabled:opacity-60 border-2 border-white/30 touch-manipulation cursor-pointer whitespace-nowrap"
          >
            <span>{isChecking ? "กำลังตรวจสอบ..." : "ชำระเงินแล้ว • ถัดไป"}</span>
            <IconArrowRight className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
