import { KYC_TYPES } from "@livingplus-app/shared";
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

import { getMediaViewUrl, uploadPrivateFile } from "@/lib/upload";
import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/_auth/resident")({
  component: ResidentPortalPage,
});

function ResidentPortalPage() {
  const staysQuery = useQuery(trpc.tenant.stays.queryOptions());
  const ticketsQuery = useQuery(trpc.tenant.maintenanceList.queryOptions());
  const notificationsQuery = useQuery(trpc.tenant.notificationsList.queryOptions());
  const claimsQuery = useQuery(trpc.tenant.paymentClaimsList.queryOptions());

  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketDescription, setTicketDescription] = useState("");

  const [claimEntryId, setClaimEntryId] = useState("");
  const [claimAmount, setClaimAmount] = useState("");
  const [claimRef, setClaimRef] = useState("");

  const [serviceType, setServiceType] = useState<"MEAL" | "HOUSEKEEPING">("MEAL");
  const [serviceSlot, setServiceSlot] = useState("LUNCH");
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [roomChangeReason, setRoomChangeReason] = useState("");
  const [moveOutDate, setMoveOutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [conditionKind, setConditionKind] = useState<"MOVE_IN" | "MOVE_OUT">("MOVE_IN");
  const [conditionNotes, setConditionNotes] = useState("");
  const [kycType, setKycType] = useState<string>(KYC_TYPES[0]);
  const [uploading, setUploading] = useState(false);

  const updateProfileMutation = useMutation(
    trpc.tenant.updateProfile.mutationOptions({
      onSuccess: () => {
        toast.success("KYC document saved");
        staysQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const kycCheckMutation = useMutation(
    trpc.tenant.kycCheck.mutationOptions({
      onSuccess: (res) => toast.success(res.summary),
      onError: (err) => toast.error(err.message),
    }),
  );

  const conditionReportMutation = useMutation(
    trpc.tenant.conditionReportCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Condition report recorded");
        setConditionNotes("");
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const createTicketMutation = useMutation(
    trpc.tenant.maintenanceCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Maintenance ticket submitted");
        setTicketTitle("");
        setTicketDescription("");
        ticketsQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const createClaimMutation = useMutation(
    trpc.tenant.paymentClaimCreate.mutationOptions({
      onSuccess: () => {
        toast.success("UPI payment claim submitted for verification");
        setClaimAmount("");
        setClaimRef("");
        claimsQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const createServiceMutation = useMutation(
    trpc.tenant.serviceOrderCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Service order requested");
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const roomChangeMutation = useMutation(
    trpc.tenant.roomChangeCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Room change request submitted");
        setRoomChangeReason("");
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const submitNoticeMutation = useMutation(
    trpc.tenant.submitNotice.mutationOptions({
      onSuccess: () => {
        toast.success("Move-out notice submitted");
        staysQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const markReadMutation = useMutation(
    trpc.tenant.markNotificationRead.mutationOptions({
      onSuccess: () => notificationsQuery.refetch(),
    }),
  );

  const stays = staysQuery.data ?? [];
  const activeStay = stays[0];
  const tickets = ticketsQuery.data ?? [];
  const notifications = notificationsQuery.data ?? [];
  const claims = claimsQuery.data ?? [];

  const handleTicket = (e: FormEvent) => {
    e.preventDefault();
    if (!activeStay) return;
    createTicketMutation.mutate({
      tenantId: activeStay.id,
      title: ticketTitle,
      description: ticketDescription,
    });
  };

  const handleClaim = (e: FormEvent) => {
    e.preventDefault();
    if (!activeStay) return;
    const targetEntryId = claimEntryId || activeStay.rentEntries[0]?.id;
    if (!targetEntryId) {
      toast.error("No rent entry available to claim against");
      return;
    }
    createClaimMutation.mutate({
      tenantId: activeStay.id,
      rentEntryId: targetEntryId,
      amount: Number(claimAmount),
      reference: claimRef,
    });
  };

  const handleServiceOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!activeStay) return;
    createServiceMutation.mutate({
      tenantId: activeStay.id,
      type: serviceType,
      forDate: new Date(serviceDate),
      slot: serviceSlot,
    });
  };

  const handleRoomChange = (e: FormEvent) => {
    e.preventDefault();
    if (!activeStay) return;
    roomChangeMutation.mutate({
      tenantId: activeStay.id,
      reason: roomChangeReason,
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Resident Portal</h1>
        <p className="text-sm text-muted-foreground">
          Manage your stay, rent ledger, UPI claims, services, room changes, and maintenance
          tickets.
        </p>
      </div>

      {staysQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your stays...</p>
      ) : !activeStay ? (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            No active PG stays linked to your account phone or email yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{activeStay.property?.name ?? "Your PG Stay"}</CardTitle>
              <CardDescription>
                Status: {activeStay.status} · Rent: ₹
                {activeStay.monthlyRent.toLocaleString("en-IN")}/mo
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <h3 className="text-sm font-semibold">Recent Rent Entries</h3>
              {activeStay.rentEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">No rent entries yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeStay.rentEntries.slice(0, 5).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-medium">
                          {entry.period} ({entry.entryType})
                        </p>
                        <p className="text-xs text-muted-foreground">{entry.status}</p>
                      </div>
                      <p className="font-semibold">₹{entry.amount.toLocaleString("en-IN")}</p>
                    </div>
                  ))}
                </div>
              )}

              {activeStay.rentEntries.length > 0 && (
                <form onSubmit={handleClaim} className="space-y-2 border-t pt-3">
                  <p className="text-sm font-semibold">Submit UPI Payment Claim</p>
                  <select
                    value={claimEntryId || activeStay.rentEntries[0]?.id || ""}
                    onChange={(e) => setClaimEntryId(e.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    {activeStay.rentEntries.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.period} ({entry.entryType}) — ₹{entry.amount}
                      </option>
                    ))}
                  </select>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      type="number"
                      required
                      placeholder="Amount (₹)"
                      value={claimAmount}
                      onChange={(e) => setClaimAmount(e.target.value)}
                    />
                    <Input
                      required
                      placeholder="UPI UTR / Reference"
                      value={claimRef}
                      onChange={(e) => setClaimRef(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={createClaimMutation.isPending}>
                    {createClaimMutation.isPending ? "Submitting..." : "Submit Claim"}
                  </Button>
                  {claims.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Latest claim: {claims[0]?.reference} ({claims[0]?.status})
                    </p>
                  )}
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Raise a Maintenance Ticket</CardTitle>
              <CardDescription>Report plumbing, electrical, Wi-Fi, or room issues.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleTicket} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="ticketTitle">Issue Title</Label>
                  <Input
                    id="ticketTitle"
                    required
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ticketDescription">Details</Label>
                  <Input
                    id="ticketDescription"
                    required
                    value={ticketDescription}
                    onChange={(e) => setTicketDescription(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={createTicketMutation.isPending}>
                  {createTicketMutation.isPending ? "Submitting..." : "Submit Ticket"}
                </Button>
              </form>

              {tickets.length > 0 && (
                <div className="mt-6 space-y-2">
                  <h3 className="text-sm font-semibold">Your Tickets</h3>
                  {tickets.slice(0, 5).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                    >
                      <span>{t.title}</span>
                      <span className="text-xs text-muted-foreground">{t.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Meals & Housekeeping</CardTitle>
              <CardDescription>Request a meal plate or room cleaning slot.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleServiceOrder} className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={serviceType}
                    onChange={(e) => {
                      const val = e.target.value as "MEAL" | "HOUSEKEEPING";
                      setServiceType(val);
                      setServiceSlot(val === "MEAL" ? "LUNCH" : "MORNING");
                    }}
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="MEAL">Meal</option>
                    <option value="HOUSEKEEPING">Housekeeping</option>
                  </select>
                  <Input
                    type="date"
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                  />
                  <Input
                    value={serviceSlot}
                    onChange={(e) => setServiceSlot(e.target.value)}
                    placeholder="Slot (e.g. LUNCH)"
                  />
                </div>
                <Button type="submit" size="sm" disabled={createServiceMutation.isPending}>
                  Request Service
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Room Change & Move-Out Notice</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleRoomChange} className="space-y-2">
                <Label htmlFor="roomChangeReason">Request Room Change / Swap</Label>
                <div className="flex gap-2">
                  <Input
                    id="roomChangeReason"
                    placeholder="Reason or preferred room..."
                    value={roomChangeReason}
                    onChange={(e) => setRoomChangeReason(e.target.value)}
                  />
                  <Button type="submit" size="sm" disabled={roomChangeMutation.isPending}>
                    Request
                  </Button>
                </div>
              </form>

              <div className="space-y-2 border-t pt-3">
                <Label>KYC Verification ({activeStay.kycVerified ? "Verified" : "Pending"})</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={kycType}
                    onChange={(e) => setKycType(e.target.value)}
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                  >
                    {KYC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        setUploading(true);
                        const fileKey = await uploadPrivateFile(file);
                        await updateProfileMutation.mutateAsync({
                          tenantId: activeStay.id,
                          kycType,
                          kycDocumentUrl: fileKey,
                        });
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Upload failed");
                      } finally {
                        setUploading(false);
                      }
                    }}
                    className="max-w-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={kycCheckMutation.isPending}
                    onClick={() => kycCheckMutation.mutate({ tenantId: activeStay.id })}
                  >
                    AI KYC Check
                  </Button>
                  {activeStay.kycDocumentUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          const url = await getMediaViewUrl(activeStay.kycDocumentUrl!);
                          window.open(url, "_blank", "noreferrer");
                        } catch (err) {
                          toast.error(
                            err instanceof Error ? err.message : "Failed to open document",
                          );
                        }
                      }}
                    >
                      View Doc
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t pt-3">
                <Label htmlFor="conditionNotes">Room Condition Report (Deposit Shield)</Label>
                <div className="flex gap-2">
                  <select
                    value={conditionKind}
                    onChange={(e) => setConditionKind(e.target.value as "MOVE_IN" | "MOVE_OUT")}
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                  >
                    <option value="MOVE_IN">Move-In</option>
                    <option value="MOVE_OUT">Move-Out</option>
                  </select>
                  <Input
                    id="conditionNotes"
                    placeholder="Room condition notes..."
                    value={conditionNotes}
                    onChange={(e) => setConditionNotes(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={conditionReportMutation.isPending}
                    onClick={() =>
                      conditionReportMutation.mutate({
                        tenantId: activeStay.id,
                        kind: conditionKind,
                        notes: conditionNotes || undefined,
                      })
                    }
                  >
                    Save
                  </Button>
                </div>
              </div>

              <div className="space-y-2 border-t pt-3">
                <Label htmlFor="moveOutDate">Submit Move-Out Notice</Label>
                <div className="flex gap-2">
                  <Input
                    id="moveOutDate"
                    type="date"
                    value={moveOutDate}
                    onChange={(e) => setMoveOutDate(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={submitNoticeMutation.isPending}
                    onClick={() =>
                      submitNoticeMutation.mutate({
                        tenantId: activeStay.id,
                        moveOutDate: new Date(moveOutDate),
                      })
                    }
                  >
                    Submit Notice
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {notifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">{n.title}</p>
                      <p className="text-xs text-muted-foreground">{n.message}</p>
                    </div>
                    {!n.readAt && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => markReadMutation.mutate({ notificationId: n.id })}
                      >
                        Mark Read
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
