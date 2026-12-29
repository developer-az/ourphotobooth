import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The only images are two tiny pixel cats, served as they are.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        // The site never uploads a picture. These rules back that up: the browser
        // refuses requests, images, media and forms that point to another site.
        headers: [{ key: "Content-Security-Policy", value: "connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; form-action 'self'; object-src 'none'; base-uri 'self'" }],
      },
    ];
  },
};

export default nextConfig;
