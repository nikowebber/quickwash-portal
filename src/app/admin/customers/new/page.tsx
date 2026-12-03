import { CustomerForm } from "@/components/CustomerForm";

export default function NewCustomer() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="page-title">New customer</h1>
      <div className="card p-5"><CustomerForm /></div>
    </div>
  );
}
