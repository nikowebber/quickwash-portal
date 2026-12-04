import type { Metadata, Viewport } from "next";
import { Geist, Montserrat, Roboto } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700", "800"] });
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: { default: "Quickwash", template: "%s · Quickwash" },
  description: "Quickwash mobile detailing: Your Driveway, Our Service.",
  appleWebApp: { capable: true, title: "Quickwash", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#3a87de", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${montserrat.variable} ${roboto.variable} ${geist.variable} antialiased`}>{children}</body>
    </html>
  );
}
