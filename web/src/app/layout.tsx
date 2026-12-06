import "./globals.css";
import type { Metadata, Viewport } from "next";
import {
  Klee_One,
  Lexend_Giga,
  Noto_Sans_JP,
  Noto_Serif_JP,
  Outfit,
} from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import type { ReactNode } from "react";
import { env } from "@/lib/env";

const notoSansJP = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const lexendGiga = Lexend_Giga({
  variable: "--font-lexend-giga",
  subsets: ["latin"],
  weight: ["400", "500", "700", "800", "900"],
});

// トピックの代表意見など、引用文を明朝体で表示するために使用
const notoSerifJP = Noto_Serif_JP({
  variable: "--font-noto-serif-jp",
  subsets: ["latin"],
  weight: ["500", "600"],
});

// 回答者画面の雑誌Q&A風デザイン：大きな「Q&A」「Q,」の英字と、手書き風の文字
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["800", "900"],
});

const kleeOne = Klee_One({
  variable: "--font-klee-one",
  subsets: ["latin"],
  weight: ["600"],
});

const isDev = process.env.NODE_ENV === "development";
const isStaging = process.env.VERCEL_TARGET_ENV === "staging";
const siteTitle = "TENJOインタビュー";
const siteDescription =
  "日本の文化や商品について、世界中の人の声をAIインタビューで集めるサービス";
const siteName = "TENJOインタビュー";
const ogImage = {
  url: "/ogp.jpg",
  width: 1200,
  height: 630,
  alt: "TENJOインタビューのOGPイメージ",
};

export const metadata: Metadata = {
  metadataBase: new URL(env.webUrl),
  title: siteTitle,
  description: siteDescription,
  keywords: [
    siteName,
    "TENJO",
    "金沢",
    "日本文化",
    "市場調査",
    "AIインタビュー",
  ],
  icons: {
    icon: isDev
      ? "/icons/pwa/icon_dev_192_v3.png"
      : isStaging
        ? "/icons/pwa/icon_staging_192.png"
        : "/icons/pwa/icon_android_192.png",
    apple: isStaging
      ? "/icons/pwa/icon_staging_ios.png"
      : "/icons/pwa/icon_ios.png",
  },
  manifest: "/manifest.json",
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    images: [ogImage],
    siteName,
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [ogImage.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#c0486f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    // 言語選択を済ませたタブでは、描画前に html に印を付けるため
    <html lang="ja" suppressHydrationWarning>
      <body
        className={`${notoSansJP.variable} ${lexendGiga.variable} ${notoSerifJP.variable} ${outfit.variable} ${kleeOne.variable} font-sans antialiased bg-qa-paper`}
      >
        <NextTopLoader showSpinner={false} color="#c0486f" />
        {children}
      </body>
    </html>
  );
}
