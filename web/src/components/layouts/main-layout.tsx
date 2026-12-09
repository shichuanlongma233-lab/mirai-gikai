"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isMainPage } from "@/lib/page-layout-utils";
import { cn } from "@/lib/utils";

interface MainLayoutProps {
  children: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const pathname = usePathname();
  const useSidebarLayout = isMainPage(pathname);

  return (
    <div
      className={cn(
        // モバイルは余白なし（ヒーロー/サムネイルを画面最上部に表示）、md以上で固定
        // ヘッダー分の上余白を確保する。パンくずを持つページは各ページ側で
        // モバイル時の上余白（pt-24 md:pt-0）を付与してヘッダー埋もれを回避する。
        // 回答者向けページは画面の幅いっぱいを使い、幅は各ページ側で決める
        "relative mx-auto w-full md:mt-16",
        // 法案一覧・法案詳細のみ、1カラム＋チャットサイドバー用のオフセット
        useSidebarLayout &&
          "max-w-[700px] pc:mr-[500px] xl:ml-[calc(calc(100vw-1180px)/2)]"
      )}
    >
      {children}
    </div>
  );
}
