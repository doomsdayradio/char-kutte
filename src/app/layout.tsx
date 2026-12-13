import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kutte · Doomsday Radio",
  description: "Deine Kutte für die Welt nach dem Ende. Ein Link, kein Konto.",
  referrer: "no-referrer",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
