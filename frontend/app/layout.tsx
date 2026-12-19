import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PhotoScene — Step Into Your Photo",
  description:
    "Upload a photo, generate a depth map, and explore it as a walkable pseudo-3D scene in your browser.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full bg-surface-dark text-text-on-dark antialiased">
        {children}
      </body>
    </html>
  );
}
