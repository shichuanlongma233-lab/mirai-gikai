import { BillCreateForm } from "@/features/bills-edit/client/components/bill-create-form";

export default function BillCreatePage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        自分で一からトピックを作る
      </h1>
      <BillCreateForm />
    </div>
  );
}
