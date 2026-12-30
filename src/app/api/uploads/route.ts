import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { put } from "@vercel/blob";
import { studioOpen } from "@/lib/auth";
import { activityRemote } from "@/lib/activity";

export const dynamic = "force-dynamic";

const types: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const maxBytes = 4 * 1024 * 1024;

export async function POST(request: Request) {
  if (!(await studioOpen())) {
    return Response.json({ error: "The studio passphrase was rejected." }, { status: 401 });
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  const extension = types[file.type];
  if (!extension) {
    return Response.json({ error: "Use a JPG, PNG, WebP, or GIF image." }, { status: 400 });
  }
  if (file.size > maxBytes) {
    return Response.json({ error: "Keep images under 4 MB." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const name = `${randomUUID()}.${extension}`;
  if (activityRemote()) {
    await put(`blog/images/${name}`, bytes, {
      access: "private",
      addRandomSuffix: false,
      contentType: file.type,
      allowOverwrite: false,
    });
    return Response.json({ url: `/api/media/blog/images/${name}`, alt: file.name.replace(/\.[^.]+$/, "") });
  }
  const directory = path.join(process.cwd(), "public", "uploads");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), bytes);
  return Response.json({ url: `/uploads/${name}`, alt: file.name.replace(/\.[^.]+$/, "") });
}
