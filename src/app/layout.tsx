import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MedLens — Clinical Information Intelligence",
  description: "AI-Powered Clinical Information Intelligence Platform. Bring your medical reports together, understand diagnostic findings, and explore your health information with greater clarity.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full bg-[#F8F5F1]">
      <body className="min-h-full flex flex-col text-[#30302E] bg-[#F8F5F1] antialiased selection:bg-[#006C78] selection:text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#006C78] focus:text-white focus:rounded-xl focus:shadow-md focus:outline-none focus:ring-2 focus:ring-[#86DFF0] font-medium text-xs"
        >
          Skip to main clinical content
        </a>
        {children}
      </body>
    </html>
  );
}
