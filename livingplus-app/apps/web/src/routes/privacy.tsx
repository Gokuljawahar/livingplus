import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl font-bold">Privacy Policy</h1>
      <p className="text-muted-foreground">
        LivingPlus collects only the information needed to coordinate PG discovery, bookings,
        resident onboarding, rent ledgers, and support.
      </p>
      <p>
        KYC documents and condition report photos are stored privately and accessed only via
        short-lived signed URLs after authorization checks.
      </p>
    </div>
  );
}
