import crypto from "node:crypto";
import { getSetting } from "@/lib/db";

interface GoogleDriveConfig {
  clientEmail: string;
  privateKey: string;
  parentFolderId: string;
}

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

export function isValidDriveId(id: string | null | undefined): id is string {
  return typeof id === "string" && DRIVE_ID_REGEX.test(id);
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function getOAuthCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  return { clientId, clientSecret };
}

const DEFAULT_OAUTH_REDIRECT_URI = "https://camera-page-6g49.vercel.app/api/auth/google/callback";

export function getOAuthRedirectUri(): string {
  return process.env.GOOGLE_REDIRECT_URI || DEFAULT_OAUTH_REDIRECT_URI;
}

export function resolveSafeOAuthReturnUrl(raw: string, fallbackOrigin: string): URL | null {
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return new URL(raw, fallbackOrigin);
  }
  try {
    const parsed = new URL(raw);
    if (parsed.origin === fallbackOrigin) return parsed;
    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return parsed;
    }
    if (parsed.protocol === "https:" && parsed.hostname === "camera-page-6g49.vercel.app") {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function cleanPrivateKey(raw: string): string {
  if (!raw) return "";
  let k = raw.trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    k = k.slice(1, -1);
  }
  return k
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}

export class DriveAuthExpiredError extends Error {
  readonly code = "DRIVE_AUTH_EXPIRED" as const;

  constructor(message = "สิทธิ์เชื่อมต่อ Google Drive หมดอายุ กรุณาเชื่อมต่อบัญชี Google ใหม่") {
    super(message);
    this.name = "DriveAuthExpiredError";
  }
}

function getGoogleDriveConfig(): GoogleDriveConfig {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
  const rawKey = process.env.GOOGLE_PRIVATE_KEY || "";
  const privateKey = cleanPrivateKey(rawKey);
  const parentFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID || "";

  return { clientEmail, privateKey, parentFolderId };
}

/**
 * สร้าง Google OAuth 2.0 Access Token โดยใช้ Refresh Token จาก Database (หากมี) หรือ Service Account
 */
export async function getAccessToken(): Promise<string> {
  // 1. ดึง Refresh Token จาก Database ก่อน (อัปเดตอัตโนมัติเมื่อกดเชื่อมต่อบัญชี)
  let dbRefreshToken: string | null = null;
  try {
    dbRefreshToken = await getSetting("google_refresh_token");
  } catch {}

  const envRefreshToken = process.env.GOOGLE_REFRESH_TOKEN || null;
  const candidateTokens = [dbRefreshToken, envRefreshToken].filter(
    (token, index, list): token is string => Boolean(token) && list.indexOf(token) === index
  );

  const { clientId, clientSecret } = getOAuthCredentials();
  const hasOAuthClient = Boolean(clientId && clientSecret);

  // 2. ถ้ามี OAuth credentials ให้ลองแลก Refresh Token เพื่อใช้พื้นที่ Drive ของเจ้าของบัญชี (15 GB+)
  if (hasOAuthClient && candidateTokens.length > 0) {
    let lastErrorDetail = "";
    for (const refreshToken of candidateTokens) {
      try {
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: "refresh_token",
          }),
        });

        const data = (await res.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };
        if (res.ok && data.access_token) {
          return data.access_token;
        }
        lastErrorDetail = `${data.error ?? res.status} ${data.error_description ?? ""}`.trim();
        console.warn("Refresh token exchange failed:", data);
      } catch (e) {
        lastErrorDetail = e instanceof Error ? e.message : String(e);
        console.warn("Failed to get access token via refresh token:", e);
      }
    }

    // อย่า fallback ไป Service Account แบบเงียบ ๆ เพราะ Service Account ไม่มี quota บน My Drive ส่วนตัว
    throw new DriveAuthExpiredError(
      `สิทธิ์เชื่อมต่อ Google Drive หมดอายุหรือถูกเพิกถอน (${lastErrorDetail || "invalid_grant"}) กรุณาเชื่อมต่อบัญชี Google ใหม่`
    );
  }

  // 3. Fallback: ใช้ Service Account เมื่อไม่ได้ตั้งค่า OAuth (เช่น ใช้กับ Shared Drive ของ Google Workspace)
  const config = getGoogleDriveConfig();
  if (!config.clientEmail || !config.privateKey) {
    if (hasOAuthClient) {
      throw new DriveAuthExpiredError(
        "ยังไม่ได้เชื่อมต่อบัญชี Google Drive กรุณากดเชื่อมต่อบัญชี Google ก่อนใช้งาน"
      );
    }
    throw new Error(
      "Google Drive credentials are not configured. Set GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_REFRESH_TOKEN or Service Account env variables."
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "RS256",
    typ: "JWT",
  };
  const claim = {
    iss: config.clientEmail,
    scope: "https://www.googleapis.com/auth/drive",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const base64Url = (obj: object) =>
    Buffer.from(JSON.stringify(obj))
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");

  const unsignedToken = `${base64Url(header)}.${base64Url(claim)}`;

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsignedToken);
  const signature = signer
    .sign(config.privateKey, "base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const jwt = `${unsignedToken}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google OAuth error: ${errorText}`);
  }

  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

/**
 * สร้างโฟลเดอร์ย่อยใน Google Drive (ใช้เวลา ~0.3-0.5 วินาที)
 */
export async function createCustomerFolder(
  accessToken: string,
  folderName: string
): Promise<{ folderId: string; folderUrl: string }> {
  const config = getGoogleDriveConfig();
  const parentFolderId = config.parentFolderId;

  // 1. สร้างในโฟลเดอร์ Studio Booth
  let createRes = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: parentFolderId ? [parentFolderId] : undefined,
    }),
  });

  // 2. หากโฟลเดอร์แม่ยังไม่ได้กดแชร์ให้บอท (404/403) ให้ fallback สร้างใน Drive ของบอททันที
  if (!createRes.ok) {
    console.warn("Could not create in parent folder, fallback to root drive folder:", await createRes.text());
    createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: "application/vnd.google-apps.folder",
      }),
    });
  }

  if (!createRes.ok) {
    throw new Error(`Failed to create Google Drive folder: ${await createRes.text()}`);
  }

  const folder = (await createRes.json()) as { id: string };
  const folderId = folder.id;

  // 3. ตั้งสิทธิ์ให้ทุกคนที่มีลิงก์เข้าดูและดาวน์โหลดได้ (Anyone with link can view)
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${folderId}/permissions?supportsAllDrives=true`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role: "reader",
          type: "anyone",
        }),
      }
    );
  } catch {
    // ข้าม
  }

  return {
    folderId,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}?usp=sharing`,
  };
}

/**
 * อัปโหลดหรืออัปเดตไฟล์ (รูปภาพ หรือ GIF) เข้าไปในโฟลเดอร์ Google Drive
 * - หากมีไฟล์ชื่อเดิมอยู่แล้ว จะทำการอัปเดตเนื้อหาทับไฟล์เดิม (PATCH in-place) เพื่อไม่ให้เกิดไฟล์ซ้ำหลายไฟล์
 * - หากยังไม่มี จะทำการสร้างไฟล์ใหม่
 */
export async function uploadFileToFolder(
  accessToken: string,
  folderId: string,
  filename: string,
  mimeType: string,
  bytes: Uint8Array
): Promise<void> {
  if (!isValidDriveId(folderId)) {
    throw new Error("Invalid Google Drive folderId");
  }

  // 1. ตรวจสอบว่าในโฟลเดอร์นี้มีไฟล์ชื่อนี้อยู่แล้วหรือไม่
  let existingFileId: string | null = null;
  try {
    const safeFilename = escapeDriveQueryValue(filename);
    const query = `'${folderId}' in parents and name='${safeFilename}' and trashed=false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name)&supportsAllDrives=true`;

    const listRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (listRes.ok) {
      const listData = (await listRes.json()) as {
        files?: Array<{ id: string; name: string }>;
      };
      if (listData.files && listData.files.length > 0) {
        existingFileId = listData.files[0].id;

        // หากมีไฟล์ชื่อซ้ำเกิน 1 ไฟล์ ลบทิ้งให้เหลือไฟล์เดียว
        if (listData.files.length > 1) {
          for (let i = 1; i < listData.files.length; i++) {
            void fetch(
              `https://www.googleapis.com/drive/v3/files/${listData.files[i].id}?supportsAllDrives=true`,
              {
                method: "DELETE",
                headers: { Authorization: `Bearer ${accessToken}` },
              }
            ).catch(() => {});
          }
        }
      }
    }
  } catch (err) {
    console.warn("Search existing file failed, falling back to create:", err);
  }

  // 2. หากมีไฟล์เดิมอยู่แล้ว ให้อัปเดตข้อมูลทับไฟล์เดิมทันที (PATCH) ไม่สร้างไฟล์ใหม่ซ้ำซ้อน
  if (existingFileId) {
    const updateRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media&supportsAllDrives=true`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": mimeType,
        },
        body: Buffer.from(bytes),
      }
    );

    if (updateRes.ok) {
      return;
    }
    console.warn("PATCH file failed, falling back to POST create:", await updateRes.text());
  }

  // 3. หากยังไม่มี ให้สร้างไฟล์ใหม่ด้วย POST multipart
  const boundary = `-------StudioBooth${Date.now()}`;

  const metadata = JSON.stringify({
    name: filename,
    parents: [folderId],
  });

  const multipartBody = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    Buffer.from(bytes),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    const errBody = await uploadRes.text();
    if (errBody.includes("storageQuotaExceeded") || errBody.includes("Service Accounts do not have storage quota")) {
      throw new DriveAuthExpiredError(
        "Service Account ไม่มีพื้นที่จัดเก็บบน Google Drive ส่วนตัว กรุณาเชื่อมต่อบัญชี Google ใหม่"
      );
    }
    throw new Error(`Failed to upload ${filename} to Drive: ${errBody}`);
  }
}

/**
 * ดึงรายการไฟล์ทั้งหมดในโฟลเดอร์ของลูกค้า
 */
export async function listFolderFiles(
  accessToken: string,
  folderId: string
): Promise<Array<{ id: string; name: string; mimeType: string; size?: string }>> {
  if (!isValidDriveId(folderId)) {
    return [];
  }
  try {
    const query = `'${folderId}' in parents and trashed=false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&fields=files(id,name,mimeType,size)&supportsAllDrives=true`;

    const res = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });

    if (!res.ok) return [];
    const data = (await res.json()) as {
      files?: Array<{ id: string; name: string; mimeType: string; size?: string }>;
    };
    return data.files || [];
  } catch (err) {
    console.error("List folder files error:", err);
    return [];
  }
}

/**
 * ดาวน์โหลดเนื้อหาไฟล์ไบนารีจาก Google Drive
 */
export async function downloadDriveFile(
  accessToken: string,
  fileId: string
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  if (!isValidDriveId(fileId)) {
    throw new Error("Invalid Google Drive fileId");
  }
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error(`Failed to download file: ${res.statusText}`);
  }

  const contentType = res.headers.get("content-type") || "application/octet-stream";
  const buffer = await res.arrayBuffer();
  return { buffer, contentType };
}
