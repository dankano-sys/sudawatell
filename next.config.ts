import type { NextConfig } from "next";

// GitHub Pages project sites serve the app under /<repo>/ — set
// NEXT_PUBLIC_BASE_PATH="/<repo>" when building for Pages (the deploy
// workflow does this automatically). Empty for local dev / custom domain.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Fully static export → can be hosted on GitHub Pages.
  output: "export",
  // GitHub Pages only serves <path>/index.html with a trailing slash.
  trailingSlash: true,
  basePath,
  images: {
    unoptimized: true,
  },
  devIndicators: false,
};

export default nextConfig;
