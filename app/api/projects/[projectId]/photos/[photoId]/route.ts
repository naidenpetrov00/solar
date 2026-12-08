import { readPublishedProjectPhoto } from "@/lib/projects/public-photo";
import { ProjectError } from "@/lib/projects/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ projectId: string; photoId: string }> },
) {
  const widths = new URL(request.url).searchParams.getAll("w");
  const [width] = widths;
  if (widths.length !== 1 || (width !== "640" && width !== "1280")) {
    return new Response(null, { status: 400, headers });
  }

  try {
    const { projectId, photoId } = await params;
    const image = await readPublishedProjectPhoto(projectId, photoId, width === "640" ? 640 : 1280);
    if (!image) return new Response(null, { status: 404, headers });
    return new Response(image, {
      headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(image.byteLength) },
    });
  } catch (error) {
    if ((error instanceof ProjectError && error.code === "missing") ||
        (error instanceof Error && (error.name === "NoSuchKey" || error.name === "NotFound"))) {
      return new Response(null, { status: 404, headers });
    }
    console.warn("Public project photo could not load", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return new Response(null, { status: 503, headers });
  }
}

