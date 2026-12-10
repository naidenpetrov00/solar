import type { NextConfig } from "next";
import { getAuthOriginConfig } from "./lib/auth-origin-config";

const storagePublicBase = process.env.CATALOG_STORAGE_PUBLIC_BASE_URL;
const storagePattern = storagePublicBase
  ? new URL(
      "catalog/assets/**",
      storagePublicBase.endsWith("/")
        ? storagePublicBase
        : `${storagePublicBase}/`,
    )
  : null;
const allowLocalStorageImage =
  process.env.NODE_ENV !== "production" &&
  storagePattern !== null;
const authOrigins = getAuthOriginConfig({
  baseUrl: process.env.BETTER_AUTH_URL,
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS,
  production: process.env.NODE_ENV === "production",
});

const nextConfig: NextConfig = {
  output: process.env.SOLAR_STANDALONE_BUILD === "1" ? "standalone" : undefined,
  outputFileTracingIncludes: {
    "/api/contact/inquiries": [
      "./lib/inquiries/pdf-inspection-worker.mjs",
      "./node_modules/@hyzyla/pdfium/package.json",
      "./node_modules/@hyzyla/pdfium/dist/index.esm.base64.js",
      "./node_modules/@hyzyla/pdfium/dist/pdfium.wasm.base64-*.js",
    ],
  },
  allowedDevOrigins: authOrigins.allowedDevHostnames.length
    ? authOrigins.allowedDevHostnames
    : undefined,
  images: {
    qualities: [75, 90],
    // Project photos must go straight to their status-checked route.
    localPatterns: [
      { pathname: "/images/**" },
      { pathname: "/_next/static/media/**" },
      ...["file", "globe", "next", "vercel", "window"].map((name) => ({ pathname: `/${name}.svg` })),
    ],
    ...(storagePattern
      ? {
          remotePatterns: [storagePattern],
          dangerouslyAllowLocalIP: allowLocalStorageImage,
        }
      : {}),
  },
};

export default nextConfig;
