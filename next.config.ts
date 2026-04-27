import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // async redirects() {
  //   return [
  //     {
  //       source: '/welcome',
  //       destination: '/welcome.html',
  //       permanent: true,
  //     },
  //   ];
  // },
  webpack: (config, { isServer }) => {
    // 在客户端构建时排除服务器端模块
    if (!isServer) {
      config.resolve = config.resolve || {}
      config.resolve.fallback = {
        ...config.resolve.fallback,
        'child_process': false,
        'fs': false,
        'path': false,
        'os': false,
      }
    }
    return config
  }
}

export default nextConfig
