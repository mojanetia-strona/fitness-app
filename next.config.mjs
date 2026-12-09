// Żelazny Dziennik na własnym serwerze (trening.ldesk.pl): ta sama apka (index.html) + API zgodne z dawnym Apps Script.
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: { cpus: 2, workerThreads: false },
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/index.html" }] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/index.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};
export default nextConfig;
