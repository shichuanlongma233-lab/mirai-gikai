import { PencilLine, Sparkles } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { SortableTableHead } from "@/components/ui/sortable-table-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/lib/routes";
import { BillActionsMenu } from "../../../client/components/bill-actions-menu/bill-actions-menu";
import { PreviewButton } from "../../../client/components/bill-list/preview-button";
import { PublishStatusBadge } from "../../../client/components/bill-list/publish-status-badge";
import { ViewButton } from "../../../client/components/bill-list/view-button";
import type {
  BillSortConfig,
  BillWithDietSession,
} from "../../../shared/types";
import { getBills } from "../../loaders/get-bills";

export async function BillList({ sortConfig }: { sortConfig: BillSortConfig }) {
  const bills = await getBills(sortConfig);

  return (
    <div>
      {/* 作り方の違い（AIに任せるか、自分で入力するか）が一目でわかるように並べる */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href={routes.billNewFromDocument()}
          className="block rounded-lg border-2 border-blue-200 bg-blue-50 p-4 hover:border-blue-400 transition-colors"
        >
          <div className="flex items-center gap-2 font-semibold text-blue-900">
            <Sparkles className="h-5 w-5" />
            AIにおまかせで作る（おすすめ）
          </div>
          <p className="mt-2 text-sm text-gray-700">
            PDFや文章の資料を入れると、AIがトピックの紹介文とインタビューの質問をまとめて下書きします。
            下書きは作成前に確認・修正でき、作ったあとも編集できます。
          </p>
        </Link>
        <Link
          href={routes.billNew()}
          className="block rounded-lg border-2 border-gray-200 bg-white p-4 hover:border-gray-400 transition-colors"
        >
          <div className="flex items-center gap-2 font-semibold text-gray-900">
            <PencilLine className="h-5 w-5" />
            自分で一から作る
          </div>
          <p className="mt-2 text-sm text-gray-700">
            空のトピックを作り、紹介文・質問などをすべて自分で入力します。
            資料がないときや、細かく決めたいとき向けです。
          </p>
        </Link>
      </div>

      <div className="mb-4 text-sm text-gray-600">
        {bills.length}件のトピック
      </div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>トピック名</TableHead>
              <SortableTableHead
                field="publish_status_order"
                currentField={sortConfig.field}
                currentOrder={sortConfig.order}
              >
                公開ステータス
              </SortableTableHead>
              <SortableTableHead
                field="submitted_date"
                currentField={sortConfig.field}
                currentOrder={sortConfig.order}
              >
                登録日
              </SortableTableHead>
              <TableHead className="w-[50px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => (
              <BillRow key={bill.id} bill={bill} />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function BillRow({ bill }: { bill: BillWithDietSession }) {
  return (
    <TableRow>
      <TableCell className="max-w-[400px]">
        <Link
          href={routes.billEdit(bill.id) as Route}
          className="block truncate font-medium hover:underline"
        >
          {bill.name}
        </Link>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <PublishStatusBadge
            billId={bill.id}
            publishStatus={bill.publish_status}
          />
          {(bill.publish_status === "draft" ||
            bill.publish_status === "coming_soon") && (
            <PreviewButton billId={bill.id} />
          )}
          {bill.publish_status === "published" && (
            <ViewButton billId={bill.id} />
          )}
        </div>
      </TableCell>
      <TableCell className="text-gray-600">
        {bill.submitted_date
          ? new Date(bill.submitted_date).toLocaleDateString("ja-JP", {
              timeZone: "Asia/Tokyo",
            })
          : "-"}
      </TableCell>
      <TableCell>
        <BillActionsMenu billId={bill.id} billName={bill.name} />
      </TableCell>
    </TableRow>
  );
}
