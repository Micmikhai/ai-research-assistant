/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the UI unobstructed in development; real errors still surface.
  devIndicators: false,
};

export default nextConfig;
