import { requirePermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/permission-policy";
import { readManagedProjectPhoto } from "@/lib/projects/photos";
import { ProjectError } from "@/lib/projects/validation";

const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; photoId: string }> },
) {
  try {
    const user = await requirePermission("projects:view");
    const { projectId, photoId } = await params;
    const photo = await readManagedProjectPhoto(user.id, projectId, photoId);
    if (!photo.body) return new Response(null, { status: 404, headers });
    return new Response(photo.body, {
      headers: {
        ...headers,
        "Content-Type": "image/webp",
        ...(photo.byteSize === undefined ? {} : { "Content-Length": String(photo.byteSize) }),
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return new Response(null, { status: error.status, headers });
    if (error instanceof ProjectError && error.code === "forbidden") {
      return new Response(null, { status: 403, headers });
    }
    if ((error instanceof ProjectError && error.code === "missing") ||
        (error instanceof Error && error.name === "NoSuchKey")) {
      return new Response(null, { status: 404, headers });
    }
    console.warn("Project photo preview could not load", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return new Response(null, { status: 503, headers });
  }
}

