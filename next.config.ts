import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Read from disk by src/lib/closeness.ts, so the build cannot see it is needed.
  outputFileTracingIncludes: { "/*": ["./model/*"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
