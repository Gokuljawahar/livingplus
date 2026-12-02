import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type StorageKind = "local" | "gcs";

export function storageKind(): StorageKind {
  const value = process.env.UPLOAD_STORAGE;
  if (value === "gcs" || value === "local") return value;
  if (process.env.GCS_BUCKET) return "gcs";
  return "local";
}

function localUploadDir(): string {
  return process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.resolve(process.cwd(), "private-uploads");
}

const LOCAL_KEY_RE =
  /^local\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(webp|png|jpg|jpeg|pdf)$/i;

export function localUploadPath(fileKey: string): string | null {
  const match = LOCAL_KEY_RE.exec(fileKey);
  return match ? path.join(localUploadDir(), `${match[1]}.${match[2]}`) : null;
}

export function newFileKey(extension: "webp" | "png" | "jpg" | "jpeg" | "pdf"): string {
  return storageKind() === "local"
    ? `local/${randomUUID()}.${extension}`
    : `uploads/${Date.now()}-${randomUUID()}.${extension}`;
}

function signingSecret(): string {
  return process.env.BETTER_AUTH_SECRET || "livingplus-local-storage-secret";
}

export function signLocalToken(fileKey: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ fileKey, exp })).toString("base64url");
  const sig = createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyLocalToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      fileKey?: string;
      exp?: number;
    };
    if (!parsed.fileKey || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.fileKey;
  } catch {
    return null;
  }
}

export async function saveLocalUpload(fileKey: string, bytes: Uint8Array): Promise<void> {
  const target = localUploadPath(fileKey);
  if (!target) throw new Error("Invalid local file key");
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function readLocalUpload(fileKey: string): Promise<Uint8Array | null> {
  const target = localUploadPath(fileKey);
  if (!target) return null;
  try {
    return await readFile(target);
  } catch {
    return null;
  }
}

export async function createSignedUploadUrl(
  fileKey: string,
  contentType: string,
  origin: string,
): Promise<{ uploadUrl: string; fileKey: string; method: "PUT" }> {
  if (storageKind() === "gcs") {
    const bucketName = process.env.GCS_BUCKET;
    if (!bucketName) throw new Error("GCS_BUCKET is not configured");
    const { Storage } = await import("@google-cloud/storage");
    const bucket = new Storage().bucket(bucketName);
    const [uploadUrl] = await bucket.file(fileKey).getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + 15 * 60 * 1000,
      contentType,
    });
    return { uploadUrl, fileKey, method: "PUT" };
  }

  const token = signLocalToken(fileKey, 900);
  return {
    uploadUrl: `${origin.replace(/\/$/, "")}/api/uploads/local/${token}`,
    fileKey,
    method: "PUT",
  };
}

export async function createSignedViewUrl(fileKey: string, origin: string): Promise<string> {
  if (fileKey.startsWith("http://") || fileKey.startsWith("https://")) {
    return fileKey;
  }
  if (storageKind() === "gcs") {
    const bucketName = process.env.GCS_BUCKET;
    if (!bucketName) throw new Error("GCS_BUCKET is not configured");
    const { Storage } = await import("@google-cloud/storage");
    const bucket = new Storage().bucket(bucketName);
    const [url] = await bucket.file(fileKey).getSignedUrl({
      version: "v4",
      action: "read",
      expires: Date.now() + 60 * 60 * 1000,
    });
    return url;
  }

  const token = signLocalToken(fileKey, 3600);
  return `${origin.replace(/\/$/, "")}/api/local-media/${token}`;
}
