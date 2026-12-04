import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BillEditForm } from "@/features/bills-edit/client/components/bill-edit-form";
import { getBillById } from "@/features/bills-edit/server/loaders/get-bill-by-id";
import { routes } from "@/lib/routes";

interface BillEditPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function BillEditPage({ params }: BillEditPageProps) {
  const { id } = await params;
  const bill = await getBillById(id);

  if (!bill) {
    notFound();
  }

  return (
    <div>
      <div className="mb-6">
        <Link
          href={routes.bills()}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          調査一覧に戻る
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">調査を編集</h1>
        <p className="text-gray-600 mt-1">調査の名前や画像などを直せます</p>
      </div>

      <BillEditForm bill={bill} />
    </div>
  );
}
