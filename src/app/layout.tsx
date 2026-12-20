import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PrepPulse — Assessment & Placement Prep Portal",
  description: "Enterprise Examination, AI Study Copilot, Mock Interviews, and Proctored Assessment Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
