import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Waktu Solat & Makluman Masjid',
  description: 'Waktu solat rasmi JAKIM, jadual imam dan makluman masjid.',
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0b1110',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
