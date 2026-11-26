import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ApplyPilot — Local job workspace",
    template: "%s · ApplyPilot",
  },
  description: "Search, review and apply to jobs from one private local workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
