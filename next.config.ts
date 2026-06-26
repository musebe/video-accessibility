import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // cloudinary-video-player is browser-only; keep it out of the server bundle
  serverExternalPackages: ['cloudinary-video-player', 'cloudinary'],
}

export default nextConfig
