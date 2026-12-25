import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "CareerRadar", template: "%s | CareerRadar" },
  description: "Private job search and application tracker.",
  robots: { index: false, follow: false },
  // How an iPhone shows it when opened from the home screen.
  appleWebApp: { capable: true, title: "CareerRadar" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e7eef7" },
    { media: "(prefers-color-scheme: dark)", color: "#101736" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Built for each visit, because src/proxy.ts gives every answer its own script key.
  await connection();
  return (
    <html lang="en" className={`${anek.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
