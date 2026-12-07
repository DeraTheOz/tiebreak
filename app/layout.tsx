import type { Metadata } from "next";
import { Fredoka, Nunito_Sans } from "next/font/google";
import { QueryProvider } from "@/lib/query/query-provider";
import { ToastProvider } from "@/components/ui/toast-provider";
import "./globals.css";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  display: "swap",
});

const nunitoSans = Nunito_Sans({
  variable: "--font-nunito-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Tiebreak", template: "%s | Tiebreak" },
  description: "Make the decision together.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fredoka.variable} ${nunitoSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <QueryProvider cacheScope="public">{children}</QueryProvider>
        <ToastProvider />
      </body>
    </html>
  );
}
