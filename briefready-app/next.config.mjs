/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Load extraction libraries from node_modules at runtime so pdfjs-dist can
  // find its worker file (the bundler does not trace pdf.worker.mjs).
  serverExternalPackages: ['pdfjs-dist', 'mammoth'],
}

export default nextConfig
