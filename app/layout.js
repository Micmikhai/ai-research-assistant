import { Geist, Geist_Mono } from "next/font/google";

// Global styles, split by section and imported in cascade order.
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/search-form.css";
import "./styles/results.css";
import "./styles/sources.css";
import "./styles/utilities.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "AI Research Assistant",
  description:
    "Ask a research question and get an answer built from web sources, with numbered citations.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
