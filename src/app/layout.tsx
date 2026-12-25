import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kutte · Doomsday Radio",
  description: "Deine Kutte für die Welt nach dem Ende. Ein Link, kein Konto.",
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  themeColor: "#151514",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de">
      <body>
        {children}
        <Script src="https://neatstats.net/view.js" />
      </body>
    </html>
  );
}
