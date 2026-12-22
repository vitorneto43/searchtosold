import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.searchtosold.net"),
  title: "Search to Sold • Properties for sale all over the world",
  description:
    "Search to Sold shows properties for sale all over the world, listed by real-estate agencies, with photos, price and location on a 3D globe. 3 free searches for investors.",
  openGraph: {
    title: "Search to Sold",
    description: "Properties for sale all over the world, listed by real-estate agencies, on a 3D globe.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#020617" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
