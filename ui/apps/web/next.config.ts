import { loadEnvConfig } from "@next/env";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";

loadEnvConfig(`${import.meta.dirname}/../..`, undefined, undefined, true);

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/env", "@repo/ui"],
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
};

const withMDX = createMDX({ options: { remarkPlugins: ["remark-gfm"] } });

export default withMDX(nextConfig);
