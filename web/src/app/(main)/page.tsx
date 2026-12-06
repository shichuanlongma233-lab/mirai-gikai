import { Clock } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/layouts/container";
import {
  getInterviewOpenBills,
  type InterviewOpenBill,
} from "@/features/bills/server/loaders/get-interview-open-bills";
import { translateTopicIntro } from "@/features/interview-config/server/services/translate-topic-intro";
import { getInterviewLPLink } from "@/features/interview-config/shared/utils/interview-links";
import { getDictionary } from "@/lib/i18n/get-dictionary";
import { LanguageButtons } from "@/lib/i18n/language-buttons";
import { LanguageChooser } from "@/lib/i18n/language-chooser";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { ProfileChooser } from "@/lib/i18n/profile-chooser";
import {
  getRequestLocale,
  getRespondentProfile,
  hasChosenLocale,
} from "@/lib/i18n/server";

/**
 * トップページ。回答を受け付けているトピック（公開中のインタビュー）を一覧にし、
 * 選ぶとそのインタビューの紹介ページへ進む。
 * 開くたびに、いちばん最初に言語を選んでもらう。
 */
export default async function Home() {
  const [locale, chosen, profile] = await Promise.all([
    getRequestLocale(),
    hasChosenLocale(),
    getRespondentProfile(),
  ]);
  const t = getDictionary(locale);
  const bills = await getInterviewOpenBills();
  // 言語を選ぶ前は翻訳しない（選んだ後に、その言語で出し直す）
  const topics = await Promise.all(
    bills.map((bill) => toTopicCard(bill, chosen ? locale : DEFAULT_LOCALE))
  );

  return (
    <>
      <LanguageChooser suggested={locale} />
      {chosen && !profile && <ProfileChooser locale={locale} />}
      <Container>
        <div className="mx-auto max-w-[640px] pt-24 pb-10 md:py-16">
          <div className="mb-6 flex justify-end">
            <LanguageButtons current={locale} />
          </div>
          <div className="flex items-end justify-between gap-4 border-b-[1.5px] border-qa-ink pb-6">
            <div className="min-w-0">
              <h1 className="text-[28px] font-bold leading-[1.4] text-qa-ink md:text-4xl">
                {t.home.title}
              </h1>
              <p className="mt-3 leading-relaxed text-qa-ink-muted">
                {t.home.lead}
              </p>
            </div>
            <Image
              src="/illustrations/qa-person.svg"
              alt=""
              width={74}
              height={108}
              className="shrink-0"
            />
          </div>

          {topics.length === 0 ? (
            <p className="mt-10 text-qa-ink-muted">{t.home.empty}</p>
          ) : (
            <>
              <h2 className="mt-8 font-qa-hand text-base text-qa-ink-muted">
                {t.home.listTitle(topics.length)}
              </h2>
              <ol className="mt-2">
                {topics.map((topic, index) => (
                  <li key={topic.id} className="border-b border-qa-ink/30">
                    <Link
                      href={getInterviewLPLink(topic.id) as Route}
                      className="group flex gap-4 py-5 transition-colors hover:bg-qa-card"
                    >
                      <span className="font-qa-hand text-2xl leading-none text-qa-ink-muted">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <h3 className="text-lg font-bold leading-[1.5] text-qa-ink group-hover:underline">
                          {topic.title}
                        </h3>
                        {topic.summary && (
                          <p className="mt-1.5 text-sm leading-relaxed text-qa-ink-muted line-clamp-2">
                            {topic.summary}
                          </p>
                        )}
                        <div className="mt-3 flex items-center justify-between gap-3">
                          {topic.estimatedDuration !== null ? (
                            <span className="inline-flex items-center gap-1 text-xs text-qa-ink-muted">
                              <Clock className="size-3.5" aria-hidden />
                              {t.duration.minutes(topic.estimatedDuration)}
                            </span>
                          ) : (
                            <span />
                          )}
                          <span className="rounded-full bg-qa-ink px-4 py-1.5 text-sm font-bold text-qa-card">
                            {t.home.start} →
                          </span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </Container>
    </>
  );
}

async function toTopicCard(bill: InterviewOpenBill, locale: Locale) {
  const title = bill.bill_content?.title || bill.name;
  const summary = bill.bill_content?.summary || "";
  const { intro } = await translateTopicIntro(
    { title, summary, content: "", themes: [] },
    locale
  );
  return {
    id: bill.id,
    title: intro.title,
    summary: intro.summary,
    estimatedDuration: bill.estimatedDuration,
  };
}
