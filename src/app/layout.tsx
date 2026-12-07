import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from '@/context/ToastContext';
import { ThemeProvider } from '@/context/ThemeContext';
import MobileBottomNav from '@/components/MobileBottomNav';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import { UnreadMessagesProvider } from '@/context/UnreadMessagesContext';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: 'Vibe',
  description: 'Conecte-se, compartilhe momentos e converse em tempo real no Vibe.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} bg-slate-50 text-slate-900 antialiased dark:bg-[#090d16] dark:text-slate-100`}
      >
        <ThemeProvider>
          <ToastProvider>
            <Suspense fallback={null}>
              <UnreadMessagesProvider>
                <div className="pb-16 md:pb-0">
                  {children}
                </div>
                <ScrollToTopButton />
                <MobileBottomNav />
              </UnreadMessagesProvider>
            </Suspense>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}