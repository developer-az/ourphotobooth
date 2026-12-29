import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The only images are two tiny pixel cats, served as they are.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        // Pages may only talk to this site, so camera pictures have nowhere else to go.
        headers: [{ key: "Content-Security-Policy", value: "connect-src 'self'; object-src 'none'; base-uri 'self'" }],
      },
    ];
  },
};

export default nextConfig;
