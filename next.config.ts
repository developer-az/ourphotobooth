import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The only images are two tiny pixel cats, served as they are.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/matte/modnet.onnx",
        has: [{ type: "query", key: "v", value: "25f165da9bfd" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        // The site never uploads a picture. These rules back that up: the browser
        // refuses requests, images, media and forms that point to another site.
        headers: [
          { key: "Content-Security-Policy", value: "connect-src 'self' blob:; img-src 'self' data: blob:; media-src 'self' blob:; form-action 'self'; object-src 'none'; base-uri 'self'" },
          // Everything comes from this site anyway. Saying so lets the browser use several threads to develop the photos.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ];
  },
};

export default nextConfig;
