import { Sparkles } from "lucide-react";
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
      {/* 調査は「自分のAIで作った資料を貼る」流れだけで作る（「自分で一から作る」の入口は 2026-12-05 に外した。ページ自体は残っている） */}
      <Link
        href={routes.billNewFromDocument()}
        className="mb-6 block rounded-lg border-2 border-blue-200 bg-blue-50 p-5 transition-colors hover:border-blue-400"
      >
        <div className="flex items-center gap-2 text-lg font-semibold text-blue-900">
          <Sparkles className="h-6 w-6" />
          新しい調査を作る
        </div>
        <p className="mt-2 text-base text-gray-700">
          ふだん使っているAI（ChatGPT や Claude
          など）と話して資料と質問を作り、ここに貼って調査を作ります。作る前に内容を確かめて直せます。作ったあとも直せます。
        </p>
      </Link>

      <div className="mb-4 text-sm text-gray-600">{bills.length}件の調査</div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>調査名</TableHead>
              <SortableTableHead
                field="publish_status_order"
                currentField={sortConfig.field}
                currentOrder={sortConfig.order}
              >
                公開の状態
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
