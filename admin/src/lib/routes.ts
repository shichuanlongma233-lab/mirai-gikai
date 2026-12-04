/**
 * admin アプリの内部ルート定義
 *
 * app/ ディレクトリの page.tsx と 1:1 対応する。
 * Link href や router.push には必ずこのファイルの関数を使うこと。
 * 新しいページを追加したらここにもルートを追加し、テストを通すこと。
 */

// ── 静的ルート ──────────────────────────────────────
export const routes = {
  login: () => "/login" as const,
  bills: () => "/bills" as const,
  billNew: () => "/bills/new" as const,
  billNewFromDocument: () => "/bills/new-from-document" as const,
  admins: () => "/admins" as const,
  interviews: () => "/interviews" as const,
  insights: () => "/insights" as const,

  // ── トピック配下 ──────────────────────────────────────
  billEdit: (billId: string) => `/bills/${billId}/edit` as const,
  billContentsEdit: (billId: string) =>
    `/bills/${billId}/contents/edit` as const,

  // インタビュー
  billInterview: (billId: string) => `/bills/${billId}/interview` as const,
  billInterviewNew: (billId: string) =>
    `/bills/${billId}/interview/new` as const,
  billInterviewEdit: (billId: string, configId: string) =>
    `/bills/${billId}/interview/${configId}/edit` as const,

  // レポート（インタビュー設定配下）
  billReports: (billId: string, configId: string) =>
    `/bills/${billId}/interview/${configId}/reports` as const,
  billReportsSearch: (billId: string, configId: string) =>
    `/bills/${billId}/interview/${configId}/reports/search` as const,
  billReportDetail: (billId: string, configId: string, sessionId: string) =>
    `/bills/${billId}/interview/${configId}/reports/${sessionId}` as const,

  // 市場調査の集計（インタビュー設定配下）
  billInsights: (billId: string, configId: string) =>
    `/bills/${billId}/interview/${configId}/insights` as const,
} as const;
