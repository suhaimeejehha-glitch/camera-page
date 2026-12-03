import { type NextRequest, NextResponse } from "next/server";
import {
  getOAuthCredentials,
  getOAuthRedirectUri,
  resolveSafeOAuthReturnUrl,
} from "@/lib/googleDrive";

export async function GET(request: NextRequest) {
  const { clientId } = getOAuthCredentials();
  if (!clientId) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID is not configured" },
      { status: 500 }
    );
  }

  const origin = request.nextUrl.origin || "https://camera-page-6g49.vercel.app";
  const redirectUri = getOAuthRedirectUri();

  const rawReturnTo = request.nextUrl.searchParams.get("returnTo") || "";
  const safeReturnUrl = resolveSafeOAuthReturnUrl(rawReturnTo, origin);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/drive");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  if (safeReturnUrl) {
    authUrl.searchParams.set("state", safeReturnUrl.toString());
  }

  return NextResponse.redirect(authUrl.toString());
}
