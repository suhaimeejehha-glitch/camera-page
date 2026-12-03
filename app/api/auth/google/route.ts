import { type NextRequest, NextResponse } from "next/server";
import { getOAuthCredentials } from "@/lib/googleDrive";

export async function GET(request: NextRequest) {
  const { clientId } = getOAuthCredentials();
  if (!clientId) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID is not configured" },
      { status: 500 }
    );
  }

  const origin = request.nextUrl.origin || "https://camera-page-6g49.vercel.app";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${origin}/api/auth/google/callback`;

  const rawReturnTo = request.nextUrl.searchParams.get("returnTo") || "";
  const safeReturnTo =
    rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") ? rawReturnTo : "";

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/drive");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  if (safeReturnTo) {
    authUrl.searchParams.set("state", safeReturnTo);
  }

  return NextResponse.redirect(authUrl.toString());
}
