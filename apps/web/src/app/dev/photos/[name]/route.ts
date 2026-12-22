import { readFile } from "node:fs/promises";
import { localPhotoPath } from "@/modules/hosting/server";

/** Development only: photos saved on this machine (see hosting/storage). */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/dev/photos/[name]">,
) {
  if (process.env.NODE_ENV === "production") {
    return new Response(null, { status: 404 });
  }
  try {
    const file = await readFile(localPhotoPath((await params).name));
    return new Response(new Uint8Array(file), {
      headers: { "Content-Type": "image/webp" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
