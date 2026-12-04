"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form } from "@/components/ui/form";

import { updateBill } from "../../server/actions/update-bill";
import {
  type Bill,
  type BillUpdateInput,
  billUpdateSchema,
} from "../../shared/types";
import { useBillForm } from "../hooks/use-bill-form";
import { BillFormFields } from "./bill-form-fields";

interface BillEditFormProps {
  bill: Bill;
}

export function BillEditForm({ bill }: BillEditFormProps) {
  const { isSubmitting, error, handleSubmit, handleCancel } = useBillForm();

  const form = useForm<BillUpdateInput>({
    resolver: zodResolver(billUpdateSchema),
    defaultValues: {
      name: bill.name,
      status: bill.status,
      originating_house: bill.originating_house,
      proposal_type: bill.proposal_type,
      status_note: bill.status_note,
      submitted_date: bill.submitted_date
        ? new Date(bill.submitted_date).toLocaleDateString("sv-SE", {
            timeZone: "Asia/Tokyo",
          })
        : "",
      thumbnail_url: bill.thumbnail_url,
      share_thumbnail_url: bill.share_thumbnail_url,
      shugiin_url: bill.shugiin_url,
      slug: bill.slug,
      is_featured: bill.is_featured,
      is_review_completed: bill.is_review_completed,
      article_kind: bill.article_kind,
      diet_session_id: bill.diet_session_id,
      knowledge_source: bill.knowledge_source ?? "",
      use_knowledge_source_in_chat: bill.use_knowledge_source_in_chat,
    },
  });

  const onSubmit = (data: BillUpdateInput) => {
    handleSubmit(
      () => updateBill(bill.id, data),
      "更新中にエラーが発生しました"
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>トピック基本情報編集</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit, notifyInvalidFields)}
            className="space-y-6"
          >
            <BillFormFields control={form.control} billId={bill.id} />

            {error && (
              <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="flex items-center gap-4">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "保存中..." : "保存"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSubmitting}
              >
                キャンセル
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

/**
 * 入力エラーがあると保存されないが、非表示の項目のエラーは画面に出ないため、
 * どの項目が原因かをトーストで知らせる。
 */
function notifyInvalidFields(
  errors: Record<string, { message?: string } | undefined>
) {
  const messages = Object.entries(errors).map(
    ([field, error]) => error?.message || field
  );
  toast.error(`保存できませんでした: ${messages.join(" / ")}`);
}
