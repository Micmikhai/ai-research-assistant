import { Geist_Mono, Schibsted_Grotesk } from "next/font/google";

// Global styles, split by section and imported in cascade order.
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/sidebar.css";
import "./styles/chat.css";
import "./styles/composer.css";
import "./styles/sources.css";
import "./styles/auth.css";
import "./styles/utilities.css";

const schibsted = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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

// viewportFit: "cover" lets the mobile layout pad itself around notches and
// home indicators with env(safe-area-inset-*).
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111214",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${schibsted.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
