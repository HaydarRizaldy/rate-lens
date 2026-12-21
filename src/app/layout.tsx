import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import { PREFS_BOOT_SCRIPT } from "@/components/prefs";
import "./globals.css";

const grotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "RateLens · KOL quote fairness checker",
  description: "Check whether a KOL's quoted rate is fair for the reach they are likely to deliver. Runs entirely in your browser.",
  applicationName: "RateLens",
  openGraph: {
    type: "website",
    siteName: "RateLens",
    title: "RateLens · KOL quote fairness checker",
    description: "Is this KOL's quote fair for the views they're likely to get? Free, runs in your browser, nothing is uploaded.",
  },
  twitter: { card: "summary" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdf6e3" },
    { media: "(prefers-color-scheme: dark)", color: "#141416" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={grotesk.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
