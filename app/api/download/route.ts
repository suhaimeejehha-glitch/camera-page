import { type NextRequest, NextResponse } from "next/server";
import {
  getAccessToken,
  listFolderFiles,
  downloadDriveFile,
  isValidDriveId,
} from "@/lib/googleDrive";

export async function GET(request: NextRequest) {
  try {
    const folderId = request.nextUrl.searchParams.get("id");
    const fileType = request.nextUrl.searchParams.get("file"); // "photo" | "video"

    if (!isValidDriveId(folderId)) {
      return NextResponse.json(
        { error: "Invalid or missing folder id" },
        { status: 400 }
      );
    }

    const accessToken = await getAccessToken();
    const files = await listFolderFiles(accessToken, folderId);

    const photoFile = files.find(
      (f) => f.name.includes("photo-strip") || f.name.endsWith(".png")
    );
    const videoFile = files.find(
      (f) =>
        f.name.includes("photo-motion") ||
        f.name.endsWith(".mp4") ||
        f.name.endsWith(".webm")
    );

    // สตรีมไฟล์ภาพ
    if (fileType === "photo") {
      if (!photoFile) {
        return NextResponse.json({ error: "Photo not ready yet" }, { status: 404 });
      }
      const { buffer, contentType } = await downloadDriveFile(
        accessToken,
        photoFile.id
      );
      return new Response(buffer, {
        headers: {
          "Content-Type": contentType || "image/png",
          "Content-Disposition": 'inline; filename="photo-strip.png"',
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    // สตรีมไฟล์วิดีโอ
    if (fileType === "video") {
      if (!videoFile) {
        return NextResponse.json({ error: "Video not ready yet" }, { status: 404 });
      }
      const { buffer, contentType } = await downloadDriveFile(
        accessToken,
        videoFile.id
      );
      return new Response(buffer, {
        headers: {
          "Content-Type": contentType || "video/mp4",
          "Content-Disposition": 'inline; filename="photo-motion.mp4"',
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    // ข้อมูลสถานะและลิงก์ของโฟลเดอร์
    return NextResponse.json({
      success: true,
      folderId,
      folderUrl: `https://drive.google.com/drive/folders/${folderId}?usp=sharing`,
      hasPhoto: !!photoFile,
      hasVideo: !!videoFile,
      photoUrl: photoFile ? `/api/download?id=${folderId}&file=photo` : null,
      videoUrl: videoFile ? `/api/download?id=${folderId}&file=video` : null,
      filesCount: files.length,
    });
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      typeof (err as { digest?: string }).digest === "string" &&
      (err as { digest: string }).digest.startsWith("NEXT_")
    ) {
      throw err;
    }
    console.error("Download route error:", err);
    return NextResponse.json(
      { error: "Failed to fetch files from Drive" },
      { status: 500 }
    );
  }
}
