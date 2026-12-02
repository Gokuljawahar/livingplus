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

export const Route = createFileRoute("/_auth/dashboard")({
  component: OwnerDashboardPage,
});

type TabKey = "overview" | "residents" | "finance" | "operations";

function OwnerDashboardPage() {
  const { session } = Route.useRouteContext();
  const [tab, setTab] = useState<TabKey>("overview");

  const summaryQuery = useQuery(trpc.owner.summary.queryOptions());
  const propertiesQuery = useQuery(trpc.owner.propertiesList.queryOptions());
  const bookingsQuery = useQuery(trpc.owner.bookingsList.queryOptions());
  const tenantsQuery = useQuery(trpc.owner.tenantsList.queryOptions());
  const claimsQuery = useQuery(trpc.owner.paymentClaimsList.queryOptions());
  const ticketsQuery = useQuery(trpc.owner.maintenanceList.queryOptions());
  const rentsQuery = useQuery(trpc.owner.rentList.queryOptions());
  const expensesQuery = useQuery(trpc.owner.expensesList.queryOptions());
  const reportQuery = useQuery(trpc.owner.reports.queryOptions());

  const properties = propertiesQuery.data ?? [];
  const [activePropertyId, setActivePropertyId] = useState("");
  const selectedPropertyId = activePropertyId || properties[0]?.id || "";

  const kitchenQuery = useQuery({
    ...trpc.owner.kitchenForecast.queryOptions({ propertyId: selectedPropertyId }),
    enabled: Boolean(selectedPropertyId),
  });
  const staffQuery = useQuery({
    ...trpc.owner.staffList.queryOptions({ propertyId: selectedPropertyId }),
    enabled: Boolean(selectedPropertyId),
  });
  const billsQuery = useQuery({
    ...trpc.owner.electricityBillsList.queryOptions({ propertyId: selectedPropertyId }),
    enabled: Boolean(selectedPropertyId),
  });
  const roomChangesQuery = useQuery({
    ...trpc.owner.roomChangesList.queryOptions({ propertyId: selectedPropertyId }),
    enabled: Boolean(selectedPropertyId),
  });

  const [propName, setPropName] = useState("");
  const [propAddress, setPropAddress] = useState("");
  const [propLocality, setPropLocality] = useState("");
  const [propCity, setPropCity] = useState("Chennai");
  const [roomNumber, setRoomNumber] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("8500");
  const [bedCount, setBedCount] = useState("2");

  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("FOOD");
  const [expenseNote, setExpenseNote] = useState("");

  const [billPeriod, setBillPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [billAmount, setBillAmount] = useState("");

  const [staffEmail, setStaffEmail] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState<"MANAGER" | "STAFF">("STAFF");

  const createPropMutation = useMutation(
    trpc.owner.propertyCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Property created");
        setPropName("");
        setPropAddress("");
        setPropLocality("");
        propertiesQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const createRoomMutation = useMutation(
    trpc.owner.roomCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Room & beds created");
        setRoomNumber("");
        propertiesQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const bookingDecisionMutation = useMutation(
    trpc.owner.bookingUpdateStatus.mutationOptions({
      onSuccess: () => {
        toast.success("Booking updated");
        bookingsQuery.refetch();
        tenantsQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const checkInMutation = useMutation(
    trpc.owner.tenantCheckIn.mutationOptions({
      onSuccess: () => {
        toast.success("Resident checked in");
        tenantsQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const checkOutMutation = useMutation(
    trpc.owner.tenantCheckOut.mutationOptions({
      onSuccess: () => {
        toast.success("Resident checked out");
        tenantsQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const depositReviewMutation = useMutation(
    trpc.owner.depositReview.mutationOptions({
      onSuccess: (data) => toast.success(data.recommendation),
      onError: (err) => toast.error(err.message),
    }),
  );

  const reviewClaimMutation = useMutation(
    trpc.owner.paymentClaimReview.mutationOptions({
      onSuccess: () => {
        toast.success("Payment claim reviewed");
        claimsQuery.refetch();
        rentsQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const updateTicketMutation = useMutation(
    trpc.owner.maintenanceUpdateStatus.mutationOptions({
      onSuccess: () => {
        toast.success("Ticket status updated");
        ticketsQuery.refetch();
        summaryQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const briefMutation = useMutation(
    trpc.owner.weeklyBrief.mutationOptions({
      onError: (err) => toast.error(err.message),
    }),
  );

  const expenseCreateMutation = useMutation(
    trpc.owner.expenseCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Expense recorded");
        setExpenseAmount("");
        setExpenseNote("");
        expensesQuery.refetch();
        reportQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const billProposeMutation = useMutation(
    trpc.owner.electricityBillPropose.mutationOptions({
      onSuccess: () => {
        toast.success("Electricity bill proposed");
        setBillAmount("");
        billsQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const billApproveMutation = useMutation(
    trpc.owner.electricityBillApprove.mutationOptions({
      onSuccess: () => {
        toast.success("Electricity bill split into resident ledger");
        billsQuery.refetch();
        rentsQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const remindersMutation = useMutation(
    trpc.owner.rentReminders.mutationOptions({
      onSuccess: (d) => toast.success(`Sent ${d.sent} rent reminder(s)`),
      onError: (err) => toast.error(err.message),
    }),
  );

  const staffCreateMutation = useMutation(
    trpc.owner.staffCreate.mutationOptions({
      onSuccess: () => {
        toast.success("Staff member added");
        setStaffEmail("");
        setStaffName("");
        staffQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const roomChangeDecideMutation = useMutation(
    trpc.owner.roomChangeDecide.mutationOptions({
      onSuccess: () => {
        toast.success("Room change updated");
        roomChangesQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const summary = summaryQuery.data;
  const bookings = bookingsQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];
  const claims = claimsQuery.data ?? [];
  const tickets = ticketsQuery.data ?? [];
  const expenses = expensesQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const staff = staffQuery.data ?? [];
  const roomChanges = roomChangesQuery.data ?? [];
  const report = reportQuery.data;

  const handleCreateProperty = (e: FormEvent) => {
    e.preventDefault();
    createPropMutation.mutate({
      name: propName,
      address: propAddress,
      locality: propLocality,
      city: propCity,
    });
  };

  const handleCreateRoom = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId) return toast.error("Create a property first");
    createRoomMutation.mutate({
      propertyId: selectedPropertyId,
      roomNumber,
      monthlyRent: Number(monthlyRent),
      bedCount: Number(bedCount),
    });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Owner Management Console</h1>
          <p className="text-sm text-muted-foreground">Welcome back, {session.data?.user.name}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {properties.length > 0 && (
            <select
              value={selectedPropertyId}
              onChange={(e) => setActivePropertyId(e.target.value)}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="outline"
            disabled={briefMutation.isPending}
            onClick={() => briefMutation.mutate({})}
          >
            {briefMutation.isPending ? "Generating Brief..." : "AI Weekly Brief"}
          </Button>
        </div>
      </div>

      {briefMutation.data && (
        <Card>
          <CardHeader>
            <CardTitle>AI Owner Weekly Briefing</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm">
            {briefMutation.data.brief}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Properties</CardDescription>
            <CardTitle className="text-2xl">{summary?.propertiesCount ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Occupancy</CardDescription>
            <CardTitle className="text-2xl">
              {summary?.occupiedBeds ?? 0} / {summary?.totalBeds ?? 0} beds
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Bookings</CardDescription>
            <CardTitle className="text-2xl">{summary?.pendingBookings ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net P&amp;L (Income - Expenses)</CardDescription>
            <CardTitle className="text-2xl">
              ₹{(report?.net ?? 0).toLocaleString("en-IN")}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {(
          [
            ["overview", "Overview & Properties"],
            ["residents", "Bookings & Residents"],
            ["finance", "Finance & Electricity"],
            ["operations", "Operations & Staff"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "default" : "ghost"}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Add Property</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateProperty} className="space-y-3">
                <Input
                  placeholder="Property Name"
                  required
                  value={propName}
                  onChange={(e) => setPropName(e.target.value)}
                />
                <Input
                  placeholder="Address"
                  required
                  value={propAddress}
                  onChange={(e) => setPropAddress(e.target.value)}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    placeholder="Locality"
                    required
                    value={propLocality}
                    onChange={(e) => setPropLocality(e.target.value)}
                  />
                  <Input
                    placeholder="City"
                    required
                    value={propCity}
                    onChange={(e) => setPropCity(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={createPropMutation.isPending}>
                  Create Property
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Add Room &amp; Beds</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateRoom} className="space-y-3">
                <Input
                  placeholder="Room Number (e.g. 101)"
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    type="number"
                    placeholder="Monthly Rent"
                    required
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                  />
                  <Input
                    type="number"
                    placeholder="Beds"
                    min={1}
                    max={20}
                    required
                    value={bedCount}
                    onChange={(e) => setBedCount(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={createRoomMutation.isPending || !selectedPropertyId}
                >
                  Add Room
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your Properties ({properties.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {properties.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded border p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.locality}, {p.city} · {p.rooms.length} rooms
                    </p>
                  </div>
                  <span className="rounded-full border px-2 py-0.5 text-xs">{p.status}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "residents" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Booking Requests</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {bookings.length === 0 ? (
                <p className="text-sm text-muted-foreground">No booking requests yet.</p>
              ) : (
                bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded border p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {b.residentName} ({b.bookingRef})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {b.phone} · {b.status}
                      </p>
                    </div>
                    {b.status === "PENDING" && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            bookingDecisionMutation.mutate({ bookingId: b.id, status: "APPROVED" })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            bookingDecisionMutation.mutate({ bookingId: b.id, status: "REJECTED" })
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Residents &amp; Deposit Shield</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {tenants.length === 0 ? (
                <p className="text-sm text-muted-foreground">No residents yet.</p>
              ) : (
                tenants.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.phone} · {t.status} · ₹{t.monthlyRent.toLocaleString("en-IN")}/mo
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {t.status === "RESERVED" && (
                        <Button
                          size="sm"
                          onClick={() => checkInMutation.mutate({ tenantId: t.id })}
                        >
                          Check In
                        </Button>
                      )}
                      {t.status === "ACTIVE" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => depositReviewMutation.mutate({ tenantId: t.id })}
                          >
                            Deposit AI
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => checkOutMutation.mutate({ tenantId: t.id })}
                          >
                            Check Out
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "finance" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>UPI Payment Claims</CardTitle>
              {selectedPropertyId && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => remindersMutation.mutate({ propertyId: selectedPropertyId })}
                >
                  Send Rent Reminders
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {claims.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payment claims yet.</p>
              ) : (
                claims.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded border p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        ₹{c.amount.toLocaleString("en-IN")} · {c.reference}
                      </p>
                      <p className="text-xs text-muted-foreground">{c.status}</p>
                    </div>
                    {c.status === "PENDING" && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            reviewClaimMutation.mutate({ claimId: c.id, status: "APPROVED" })
                          }
                        >
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            reviewClaimMutation.mutate({ claimId: c.id, status: "REJECTED" })
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Expenses &amp; Electricity Split</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedPropertyId) return;
                  expenseCreateMutation.mutate({
                    propertyId: selectedPropertyId,
                    category: expenseCategory,
                    amount: Number(expenseAmount),
                    spentOn: new Date(),
                    note: expenseNote || undefined,
                  });
                }}
                className="grid gap-2 sm:grid-cols-3"
              >
                <Input
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  placeholder="Category"
                />
                <Input
                  type="number"
                  required
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="Amount (₹)"
                />
                <Button type="submit" size="sm">
                  Add Expense
                </Button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedPropertyId) return;
                  billProposeMutation.mutate({
                    propertyId: selectedPropertyId,
                    period: billPeriod,
                    totalAmount: Number(billAmount),
                  });
                }}
                className="grid gap-2 border-t pt-3 sm:grid-cols-3"
              >
                <Input
                  value={billPeriod}
                  onChange={(e) => setBillPeriod(e.target.value)}
                  placeholder="YYYY-MM"
                />
                <Input
                  type="number"
                  required
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="Total Bill (₹)"
                />
                <Button type="submit" size="sm" variant="outline">
                  Propose Bill
                </Button>
              </form>

              {bills.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                >
                  <span>
                    {b.period} · ₹{b.totalAmount} ({b.status})
                  </span>
                  {b.status === "DRAFT" && (
                    <Button size="sm" onClick={() => billApproveMutation.mutate({ billId: b.id })}>
                      Split &amp; Post
                    </Button>
                  )}
                </div>
              ))}
              {expenses.slice(0, 4).map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between rounded border px-3 py-2 text-xs"
                >
                  <span>{e.category}</span>
                  <span>₹{e.amount.toLocaleString("en-IN")}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "operations" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Maintenance &amp; Room Changes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded border p-3 text-sm"
                >
                  <span>
                    {t.title} ({t.status})
                  </span>
                  {t.status !== "RESOLVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateTicketMutation.mutate({ ticketId: t.id, status: "RESOLVED" })
                      }
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              ))}
              {roomChanges.map((rc) => (
                <div
                  key={rc.id}
                  className="flex items-center justify-between rounded border p-3 text-sm"
                >
                  <span>
                    {rc.requestType}: {rc.reason || "Swap"} ({rc.status})
                  </span>
                  {rc.status !== "APPROVED" && rc.status !== "REJECTED" && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          roomChangeDecideMutation.mutate({ requestId: rc.id, status: "APPROVED" })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          roomChangeDecideMutation.mutate({ requestId: rc.id, status: "REJECTED" })
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Kitchen Forecast &amp; Staff</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {kitchenQuery.data && (
                <div className="rounded border p-3 text-sm">
                  <p className="font-semibold">Tomorrow ({kitchenQuery.data.date})</p>
                  <p className="text-muted-foreground">
                    Estimated plates: {kitchenQuery.data.estimatedPlates} (Opted-in:{" "}
                    {kitchenQuery.data.optedInForMeals})
                  </p>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedPropertyId) return;
                  staffCreateMutation.mutate({
                    propertyId: selectedPropertyId,
                    email: staffEmail,
                    name: staffName,
                    role: staffRole,
                  });
                }}
                className="space-y-2 border-t pt-3"
              >
                <Label>Add Property Staff</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input
                    required
                    placeholder="Name"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                  />
                  <Input
                    required
                    type="email"
                    placeholder="Email"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                  />
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as "MANAGER" | "STAFF")}
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="STAFF">Staff</option>
                    <option value="MANAGER">Manager</option>
                  </select>
                </div>
                <Button type="submit" size="sm">
                  Add Staff
                </Button>
              </form>

              {staff.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded border px-3 py-2 text-xs"
                >
                  <span>{s.user?.name || s.user?.email || s.userId}</span>
                  <span>{s.role}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
