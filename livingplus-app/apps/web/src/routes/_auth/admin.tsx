import { Button } from "@livingplus-app/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@livingplus-app/ui/components/card";
import { Input } from "@livingplus-app/ui/components/input";
import { Label } from "@livingplus-app/ui/components/label";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/_auth/admin")({
  component: AdminConsolePage,
});

function AdminConsolePage() {
  const overviewQuery = useQuery(trpc.admin.overview.queryOptions());
  const leadsQuery = useQuery(trpc.admin.leadsList.queryOptions());
  const propertiesQuery = useQuery(trpc.admin.propertiesList.queryOptions());

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [onboardOwnerEmail, setOnboardOwnerEmail] = useState("");
  const [onboardOwnerName, setOnboardOwnerName] = useState("");
  const [onboardPropName, setOnboardPropName] = useState("");
  const [onboardAddress, setOnboardAddress] = useState("");
  const [onboardLocality, setOnboardLocality] = useState("");

  const onboardMutation = useMutation(
    trpc.admin.conciergeOnboard.mutationOptions({
      onSuccess: () => {
        toast.success("Owner & property onboarded");
        setOnboardOwnerEmail("");
        setOnboardOwnerName("");
        setOnboardPropName("");
        setOnboardAddress("");
        setOnboardLocality("");
        propertiesQuery.refetch();
        overviewQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const updateLeadMutation = useMutation(
    trpc.admin.leadUpdate.mutationOptions({
      onSuccess: () => {
        toast.success("Lead updated");
        setSelectedLeadId(null);
        setNotes("");
        leadsQuery.refetch();
        overviewQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const togglePropertyMutation = useMutation(
    trpc.admin.propertyUpdate.mutationOptions({
      onSuccess: () => {
        toast.success("Property updated");
        propertiesQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  if (overviewQuery.error) {
    return (
      <div className="mx-auto max-w-4xl p-8">
        <Card>
          <CardContent className="py-8 text-sm text-destructive">
            {overviewQuery.error.message}
          </CardContent>
        </Card>
      </div>
    );
  }

  const overview = overviewQuery.data;
  const leads = leadsQuery.data ?? [];
  const properties = propertiesQuery.data ?? [];

  const handleSaveNotes = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) return;
    updateLeadMutation.mutate({ leadId: selectedLeadId, internalNotes: notes });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Platform Admin Console</h1>
        <p className="text-sm text-muted-foreground">
          Manage PG leads, properties, owners, and platform catalogs.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>PG Owners</CardDescription>
            <CardTitle className="text-2xl">{overview?.owners ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Properties</CardDescription>
            <CardTitle className="text-2xl">{overview?.properties ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>New Leads</CardDescription>
            <CardTitle className="text-2xl">{overview?.newLeads ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Tenants</CardDescription>
            <CardTitle className="text-2xl">{overview?.activeTenants ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Concierge Onboard Property</CardTitle>
            <CardDescription>
              Create an owner account and live PG property in one step.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onboardMutation.mutate({
                  ownerEmail: onboardOwnerEmail,
                  ownerName: onboardOwnerName,
                  propertyName: onboardPropName,
                  address: onboardAddress,
                  locality: onboardLocality,
                });
              }}
              className="grid gap-3 sm:grid-cols-5"
            >
              <Input
                required
                placeholder="Owner Name"
                value={onboardOwnerName}
                onChange={(e) => setOnboardOwnerName(e.target.value)}
              />
              <Input
                required
                type="email"
                placeholder="Owner Email"
                value={onboardOwnerEmail}
                onChange={(e) => setOnboardOwnerEmail(e.target.value)}
              />
              <Input
                required
                placeholder="Property Name"
                value={onboardPropName}
                onChange={(e) => setOnboardPropName(e.target.value)}
              />
              <Input
                required
                placeholder="Locality"
                value={onboardLocality}
                onChange={(e) => setOnboardLocality(e.target.value)}
              />
              <div className="flex gap-2">
                <Input
                  required
                  placeholder="Address"
                  value={onboardAddress}
                  onChange={(e) => setOnboardAddress(e.target.value)}
                />
                <Button type="submit" disabled={onboardMutation.isPending}>
                  Onboard
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Owner Leads ({leads.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {leads.length === 0 ? (
              <p className="text-sm text-muted-foreground">No leads submitted yet.</p>
            ) : (
              leads.map((l) => (
                <div key={l.id} className="space-y-2 rounded border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{l.propertyName}</p>
                      <p className="text-xs text-muted-foreground">
                        {l.ownerName} ({l.phone}) · {l.locality}, {l.city}
                      </p>
                    </div>
                    <span className="rounded-full border px-2 py-0.5 text-xs">{l.status}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateLeadMutation.mutate({ leadId: l.id, status: "CONTACTED" })
                      }
                    >
                      Mark Contacted
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        updateLeadMutation.mutate({ leadId: l.id, status: "ONBOARDED" })
                      }
                    >
                      Mark Onboarded
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSelectedLeadId(l.id);
                        setNotes(l.internalNotes ?? "");
                      }}
                    >
                      Notes
                    </Button>
                  </div>
                </div>
              ))
            )}
            {selectedLeadId && (
              <form onSubmit={handleSaveNotes} className="space-y-2 rounded border p-3">
                <Label htmlFor="leadNotes">Internal Notes</Label>
                <Input id="leadNotes" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <div className="flex gap-2">
                  <Button type="submit" size="sm">
                    Save Notes
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedLeadId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Properties ({properties.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {properties.length === 0 ? (
              <p className="text-sm text-muted-foreground">No properties yet.</p>
            ) : (
              properties.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded border p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.locality}, {p.city} · {p.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={p.featured ? "default" : "outline"}
                      onClick={() =>
                        togglePropertyMutation.mutate({ propertyId: p.id, featured: !p.featured })
                      }
                    >
                      {p.featured ? "Featured" : "Feature"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        togglePropertyMutation.mutate({
                          propertyId: p.id,
                          status: p.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                        })
                      }
                    >
                      {p.status === "ACTIVE" ? "Pause" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
