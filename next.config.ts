import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@libsql/client", "googleapis"],
  outputFileTracingIncludes: {
    "/manual": ["./docs/user-manual.md"],
  },
};

export default nextConfig;
