import type { NextConfig } from "next";

// Static export: the whole app is plain files, with no server at request time.
// cacheComponents and partialPrefetching are not supported with output: "export"
// (node_modules/next/dist/docs/app/guides/static-exports.md), so both stay off.
const nextConfig: NextConfig = {
  output: "export",
  cacheComponents: false,
  partialPrefetching: false,
};

export default nextConfig;
