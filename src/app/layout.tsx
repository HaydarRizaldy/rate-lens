import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RateLens · KOL quote fairness checker",
  description:
    "Check whether a KOL's quoted rate is fair for the reach they are likely to deliver. Runs entirely in your browser.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
