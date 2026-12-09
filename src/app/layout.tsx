import type { Metadata } from "next";
import { Inter, Syne } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const syne = Syne({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://beaconix.vercel.app"),
  title: {
    default: "Beaconix — Quotes, Invoices & Payments for Service Businesses",
    template: "%s | Beaconix",
  },
  description:
    "Manage customers, schedule jobs, send GST-ready quotations and invoices, record partial payments, and export financial reports in one calm workspace.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://beaconix.vercel.app",
    siteName: "Beaconix",
    title: "Beaconix — Quotes, Invoices & Payments for Service Businesses",
    description:
      "Keep track of customers, schedule jobs, create GST-ready invoices, record partial payments, and export clean business reports.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Beaconix — Quotes, Invoices & Payments for Service Businesses",
    description:
      "Quotes, GST-ready invoices, job scheduling, and payment tracking for Indian service businesses.",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem("beaconix-theme");var d=t==="dark";if(d){document.documentElement.classList.add("dark");document.documentElement.setAttribute("data-theme","dark");}else{document.documentElement.classList.remove("dark");document.documentElement.setAttribute("data-theme","light");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${syne.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
