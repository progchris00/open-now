import { EmptyState } from "@/components/ui/states";

/** C1 Choose your area and shop. The shop list arrives with S1-09.2. */
export default function HomePage() {
  return (
    <section aria-labelledby="home-heading" className="grid gap-4">
      <h1 id="home-heading" className="text-2xl font-bold">
        Shops near you
      </h1>
      <EmptyState title="Pick your area to see open shops." />
    </section>
  );
}
