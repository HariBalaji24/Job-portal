import type { Metadata } from "next";
import { Anek_Latin } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Fresher Radar: jobs and internships for 0 to 3 years",
  description:
    "New jobs and internships in India for people with 0 to 3 years of experience, linked straight to company career pages.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anek.variable} antialiased`}>
      <body>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
