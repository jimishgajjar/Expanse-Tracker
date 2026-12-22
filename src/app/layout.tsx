import type { Metadata, Viewport } from "next";
import { Overpass, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PreviewFeatures } from "@/components/settings-provider";
import { householdFeaturesEnabled } from "@/lib/household-features";
import { merchantRulesEnabled } from "@/lib/merchant-rule-feature";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { DensityPreference } from "@/components/display-density";
import { Toaster } from "@/components/ui/sonner";

// Overpass descends from Highway Gothic, the lettering on road signs: open shapes that read
// quickly at any size. One family does everything; size and weight carry the hierarchy.
const overpass = Overpass({ variable: "--font-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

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
    { media: "(prefers-color-scheme: light)", color: "#16202c" },
    { media: "(prefers-color-scheme: dark)", color: "#131c26" },
  ],
};

/*
 * Direction "Clear signs" (seed e417bd4b, wayfinding).
 * THESIS: a household finds its number the way a traveller finds a gate.
 * OWN-WORLD: ink sign boards, large plain letters, sign yellow for "go here" and "you are here".
 * STORY: what can we spend, what is coming up, where the money sits.
 * FIRST VIEWPORT: one ink board with Safe to spend, the period's figures in rows beside it.
 * FORM: Overpass (drawn from highway lettering), rows rather than tiles, flat surfaces.
 * FINISH: contrast 4.5:1 or better, nothing under 14px, both themes, phone first-class.
 */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${overpass.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* Browser extensions add attributes to <body>; this covers only its own attributes. */}
      <body suppressHydrationWarning className="min-h-full bg-background text-foreground">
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
