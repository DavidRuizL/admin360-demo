/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // El linter del stack C3 es Biome; evita que Next herede el .eslintrc del proyecto Vue padre
  eslint: { ignoreDuringBuilds: true },
}
export default nextConfig
