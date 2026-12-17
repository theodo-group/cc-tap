import type { Metadata } from 'next'
import { Geist, Geist_Mono, Press_Start_2P } from 'next/font/google'
import './globals.css'
import { ServerConnection } from '@/components/layout/server-connection'
import { Sidebar } from '@/components/layout/sidebar'
import { BottomNav } from '@/components/layout/bottom-nav'
import { ThemeProvider } from '@/components/theme-provider'
import { KeyboardNavProvider } from '@/components/keyboard-nav-provider'
import { SidebarProvider } from '@/components/layout/sidebar-context'
import { ClientLayout } from '@/components/layout/client-layout'
import { ToastProvider } from '@/components/ui/toast'
import { DevServerMarker } from '@/components/layout/dev-server-marker'
import { devServerTitle, readDevServer } from '@/lib/dev-server'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

const pressStart2P = Press_Start_2P({
  variable: '--font-press-start',
  weight: '400',
  subsets: ['latin'],
})

const SITE_TITLE = { default: 'cc-tap', template: '%s · cc-tap' }
const FALLBACK_SITE_URL = 'https://github.com/theodo-group/cc-tap'
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? FALLBACK_SITE_URL
const OG_DESCRIPTION =
  'See what you actually did with Claude Code — usage, costs, sessions, and tools, straight from your ~/.claude/. No cloud, no telemetry. npx cc-tap'

// Lightning CSS, which Tailwind and Turbopack run on globals.css, does not parse ::highlight().
const SEARCH_HIGHLIGHT_CSS = `
::highlight(replay-hit),
::highlight(drawer-hit) {
  background-color: color-mix(in oklch, var(--primary) 30%, transparent);
  color: var(--foreground);
}
::highlight(replay-hit-current),
::highlight(drawer-hit-current) {
  background-color: color-mix(in oklch, var(--primary) 70%, transparent);
  color: var(--primary-foreground);
}
`

function resolveMetadataBase(): URL {
  try {
    return new URL(SITE_URL)
  } catch {
    return new URL(FALLBACK_SITE_URL)
  }
}

const SITE_METADATA: Metadata = {
  metadataBase: resolveMetadataBase(),
  description: OG_DESCRIPTION,
  keywords: ['claude code', 'anthropic', 'analytics', 'dashboard', 'developer tools', 'local-first'],
  openGraph: {
    title: 'cc-tap — local analytics for Claude Code',
    description: OG_DESCRIPTION,
    url: SITE_URL,
    siteName: 'cc-tap',
    type: 'website',
    images: [{ url: '/dashboard-dark.png', width: 1200, height: 630, alt: 'cc-tap dashboard' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'cc-tap — local analytics for Claude Code',
    description: OG_DESCRIPTION,
    images: ['/dashboard-dark.png'],
  },
}

export function generateMetadata(): Metadata {
  return { ...SITE_METADATA, title: devServerTitle(SITE_TITLE, readDevServer()) }
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const devServer = readDevServer()
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style>{SEARCH_HIGHLIGHT_CSS}</style>
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('theme');document.documentElement.classList.toggle('dark',t!=='light');if(localStorage.getItem('cc-sidebar-collapsed')==='true')document.documentElement.dataset.sidebar='collapsed'}catch(e){}})()` }} />
      </head>
      <body suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${pressStart2P.variable} antialiased`}>
        {devServer && <DevServerMarker devServer={devServer} />}
        <ServerConnection>
          <ThemeProvider>
            <ToastProvider>
              <SidebarProvider>
                <div className="flex min-h-screen">
                  <Sidebar />
                  <ClientLayout demo={!!process.env.CC_LENS_DEMO} bundle={!!process.env.CC_TAP_BUNDLE}>{children}</ClientLayout>
                </div>
                <BottomNav />
                <KeyboardNavProvider />
              </SidebarProvider>
            </ToastProvider>
          </ThemeProvider>
        </ServerConnection>
      </body>
    </html>
  )
}
