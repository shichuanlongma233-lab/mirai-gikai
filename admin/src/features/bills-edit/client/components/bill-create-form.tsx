"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form } from "@/components/ui/form";

import { createBill } from "../../server/actions/create-bill";
import { type BillCreateInput, billCreateSchema } from "../../shared/types";
import { useBillForm } from "../hooks/use-bill-form";
import { BillFormFields } from "./bill-form-fields";

export function BillCreateForm() {
  const { isSubmitting, error, handleSubmit, handleCancel } = useBillForm();

  const form = useForm<BillCreateInput>({
    resolver: zodResolver(billCreateSchema),
    defaultValues: {
      name: "",
      status: "preparing",
      originating_house: "HR",
      proposal_type: null,
      status_note: null,
      submitted_date: new Date().toLocaleDateString("sv-SE", {
        timeZone: "Asia/Tokyo",
      }),
      thumbnail_url: null,
      share_thumbnail_url: null,
      shugiin_url: null,
      slug: null,
      is_featured: false,
      is_review_completed: true,
      article_kind: "standard",
      diet_session_id: null,
      knowledge_source: "",
      use_knowledge_source_in_chat: false,
    },
  });

  const onSubmit = (data: BillCreateInput) => {
    handleSubmit(() => createBill(data), "作成中にエラーが発生しました");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>調査を新しく作る</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit, notifyInvalidFields)}
            className="space-y-6"
          >
            <BillFormFields control={form.control} />

            {error && (
              <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="flex items-center gap-4">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "作成中..." : "作成"}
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
