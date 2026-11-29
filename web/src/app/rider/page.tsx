import { EmptyState } from "@/components/ui/states";

export default function Page() {
  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-bold">Rider home</h1>
      <EmptyState title="Sign in to continue." />
    </section>
  );
}
