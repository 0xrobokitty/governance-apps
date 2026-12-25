// app/layout.tsx
import "./globals.css";
import { ThemeScript } from "@/components/ThemeScript";
import { Web3Providers } from "@/web3/providers";
import { ProtocolProvider } from "@/state/protocol";
import { IdentityProvider } from "@/state/identity";
import { Toaster } from "@/components/ui/Toast";
import { PendingTransactions } from "@/components/PendingTransactions";
import { Header } from "@/components/Header";
import { GovernanceAppFooter, GovernanceAppNotice } from "./GovernanceShell";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link
          rel="manifest"
          href="/manifest.webmanifest"
          crossOrigin="use-credentials"
        />
      </head>
      <body>
        <Web3Providers>
          <ProtocolProvider>
            <IdentityProvider>
              <div className="flex min-h-screen flex-col bg-app text-text-primary font-sans">
                <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[100] focus:rounded-lg focus:bg-surface focus:p-3 focus:ring-2">
                  Skip to content
                </a>
                <Header />
                <GovernanceAppNotice />
                <PendingTransactions />
                <main id="main-content" tabIndex={-1} className="flex-1 scroll-mt-20 outline-none">{children}</main>
                <GovernanceAppFooter />
              </div>
              <Toaster />
            </IdentityProvider>
          </ProtocolProvider>
        </Web3Providers>
      </body>
    </html>
  );
}
