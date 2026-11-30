import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TournamentProvider } from "@/components/TournamentProvider";
import { AppearanceProvider } from "@/components/AppearanceProvider";
import { AppearanceMenu } from "@/components/AppearanceMenu";
import { APPEARANCE_BOOT_SCRIPT } from "@/lib/appearance";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Battle Royale - Character Tournament",
  description: "The ultimate character ranking tournament. Vote on matchups until a champion emerges!",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      translate="no"
      data-theme="arcade"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // The boot script sets data-theme/data-motion before hydration
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <AppearanceProvider>
          <TournamentProvider>{children}</TournamentProvider>
          <AppearanceMenu />
        </AppearanceProvider>
      </body>
      <Analytics />
      <SpeedInsights />
    </html>
  );
}
