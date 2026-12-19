import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Search to Sold • AI that finds properties for sale worldwide",
  description:
    "Search to Sold uses AI to find properties for sale anywhere in the world and connects investors with the real-estate agencies selling them. 3 free searches.",
  openGraph: {
    title: "Search to Sold",
    description: "AI that finds properties for sale worldwide and connects investors with real-estate agencies.",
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
