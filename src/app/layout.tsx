import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PreviewFeatures } from "@/components/settings-provider";
import { householdFeaturesEnabled } from "@/lib/household-features";
import { merchantRulesEnabled } from "@/lib/merchant-rule-feature";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { DensityPreference } from "@/components/display-density";
import { MENU_SCRIPT } from "@/lib/menu-state";
import { Toaster } from "@/components/ui/sonner";

// One clean sans for everything, headline balances included. latin-ext carries the rupee sign.
const figtree = Figtree({ variable: "--font-sans", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Expense Tracker",
  description: "Track income, expenses, accounts and categories across personal and shared trackers.",
  applicationName: "Expense Tracker",
  appleWebApp: { capable: true, title: "Expense Tracker", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Let content + safe-area insets extend under the notch / home indicator so
  // the app chrome can reach the screen edges like a native app.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1512" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${figtree.variable} h-full antialiased`}
    >
      {/* Browser extensions add attributes to <body>; this covers only its own attributes. */}
      <body suppressHydrationWarning className="min-h-full bg-background text-foreground">
        {/* Sets the side menu width before the first paint, so it never jumps on load. */}
        <script dangerouslySetInnerHTML={{ __html: MENU_SCRIPT }} />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <PreviewFeatures rules={merchantRulesEnabled()} comments={householdFeaturesEnabled()}>{children}</PreviewFeatures>
          <DensityPreference />
          <Toaster richColors position="top-center" />
          <ServiceWorkerRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
