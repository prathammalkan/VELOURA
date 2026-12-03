import type { Metadata } from "next";
import { Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import AnnouncementBar from '@/components/AnnouncementBar';
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StoreProvider from "@/components/StoreProvider";
import ToastContainer from "@/components/ui/ToastContainer";

const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-heading" });
const poppins = Poppins({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-body" });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://velouraluxury.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Veloura Luxury | Fine Anti-Tarnish Jewellery",
    template: "%s | Veloura Luxury",
  },
  description:
    "Exquisite women's anti-tarnish 18k gold vermeil and freshwater pearl jewellery crafted for the modern era.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "Veloura Luxury",
    title: "Veloura Luxury | Fine Anti-Tarnish Jewellery",
    description:
      "Demi-fine 18k gold vermeil necklaces, pearl drops, tennis bracelets, and rings engineered to resist tarnish.",
    images: [
      {
        url: "/brand/editorial-1.png",
        width: 1200,
        height: 1500,
        alt: "Veloura Luxury 18k Gold Vermeil Jewellery",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veloura Luxury | Fine Anti-Tarnish Jewellery",
    description:
      "Demi-fine 18k gold vermeil necklaces, pearl drops, tennis bracelets, and rings engineered to resist tarnish.",
    images: ["/brand/editorial-1.png"],
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Veloura Luxury",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/logo-light.png`,
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer service",
    email: "concierge@velouraluxury.com",
    areaServed: "IN",
    availableLanguage: ["English", "Hindi"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${playfair.variable} ${poppins.variable} font-body antialiased bg-ivory text-primary min-h-screen selection:bg-blush selection:text-primary flex flex-col`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <StoreProvider>
          <AnnouncementBar />
          <Navbar />
          <main className="flex-grow">
            {children}
          </main>
          <Footer />
          <ToastContainer />
        </StoreProvider>
      </body>
    </html>
  );
}
