import type { Metadata } from 'next'
import { Geist_Mono, Sora } from 'next/font/google'
import { Toaster } from '@/components/ui/toaster'
import './globals.css'

const sora = Sora({
  variable: '--font-sora',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: {
    default: 'HeWa',
    template: 'HeWa - %s',
  },
  description:
    'Sistema de monitoramento térmico e integridade operacional para ambientes industriais.',
  icons: {
    icon: '/HeWa_logo.webp',
    shortcut: '/HeWa_logo.webp',
    apple: '/HeWa_logo.webp',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={`${sora.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster />
      </body>
    </html>
  )
}
