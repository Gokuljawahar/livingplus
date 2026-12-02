import { ENV } from "../env";

function serverBaseUrl(): string {
  const url = ENV.VITE_SERVER_URL || (typeof window !== "undefined" ? window.location.origin : "");
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

export async function uploadPrivateFile(file: File): Promise<string> {
  const extMatch = file.name.toLowerCase().match(/\.(webp|png|jpg|jpeg|pdf)$/);
  const extension = (extMatch?.[1] ?? (file.type === "application/pdf" ? "pdf" : "webp")) as
    | "webp"
    | "png"
    | "jpg"
    | "jpeg"
    | "pdf";

  const presignRes = await fetch(`${serverBaseUrl()}/api/uploads/presign`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extension, contentType: file.type }),
  });

  if (!presignRes.ok) {
    throw new Error("Failed to get upload URL");
  }

  const { uploadUrl, fileKey } = (await presignRes.json()) as {
    uploadUrl: string;
    fileKey: string;
  };

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });

  if (!putRes.ok) {
    throw new Error("Failed to upload file");
  }

  return fileKey;
}

export async function getMediaViewUrl(fileKey: string): Promise<string> {
  if (fileKey.startsWith("http://") || fileKey.startsWith("https://")) {
    return fileKey;
  }
  const res = await fetch(
    `${serverBaseUrl()}/api/media/view-url?fileKey=${encodeURIComponent(fileKey)}`,
    { credentials: "include" },
  );
  if (!res.ok) {
    throw new Error("Failed to resolve media URL");
  }
  const data = (await res.json()) as { url: string };
  return data.url;
}
