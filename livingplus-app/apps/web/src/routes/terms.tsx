import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl font-bold">Terms & Conditions</h1>
      <p className="text-muted-foreground">
        By using LivingPlus, residents and PG owners agree to provide accurate property, booking,
        and payment claim information.
      </p>
      <p>
        Bed holds expire automatically after the property&apos;s configured lock window if not
        confirmed by the property owner.
      </p>
    </div>
  );
}
