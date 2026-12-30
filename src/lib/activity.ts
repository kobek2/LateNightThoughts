import "server-only";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { StoreData } from "./types";

const pathname = "blog/store.json";

export class StoreWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreWriteError";
  }
}

export function activityRemote() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function isActivityConflict(error: unknown) {
  return error instanceof BlobPreconditionFailedError;
}

export async function readRemoteStore(): Promise<(StoreData & { etag: string }) | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const text = await new Response(result.stream).text();
  const parsed = JSON.parse(text) as Partial<StoreData>;
  if (
    !parsed ||
    !Array.isArray(parsed.posts) ||
    !Array.isArray(parsed.comments) ||
    !Array.isArray(parsed.reactions)
  ) {
    throw new StoreWriteError("The saved blog could not be read.");
  }
  return {
    posts: parsed.posts,
    comments: parsed.comments,
    reactions: parsed.reactions,
    reads: Array.isArray(parsed.reads) ? parsed.reads : [],
    etag: result.blob.etag.replace(/^W\//, "").replaceAll('"', ""),
  };
}

export async function writeRemoteStore(store: StoreData, etag: string | null) {
  try {
    await put(
      pathname,
      JSON.stringify({
        posts: store.posts,
        comments: store.comments,
        reactions: store.reactions,
        reads: store.reads,
      }),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        cacheControlMaxAge: 60,
        ...(etag ? { ifMatch: etag } : {}),
      },
    );
  } catch (error) {
    if (isActivityConflict(error)) throw error;
    throw new StoreWriteError("That could not be saved on the live site.");
  }
}
