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

export const Route = createFileRoute("/bookings")({
  component: BookingLookupPage,
});

function BookingLookupPage() {
  const [bookingRef, setBookingRef] = useState("");
  const [phone, setPhone] = useState("");
  const [submitted, setSubmitted] = useState<{ bookingRef: string; phone: string } | null>(null);

  const statusQuery = useQuery({
    ...trpc.booking.status.queryOptions({
      bookingRef: submitted?.bookingRef ?? "",
      phone: submitted?.phone ?? "",
    }),
    enabled: Boolean(submitted),
  });

  const cancelMutation = useMutation(
    trpc.booking.cancel.mutationOptions({
      onSuccess: () => {
        toast.success("Booking cancelled");
        statusQuery.refetch();
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted({ bookingRef: bookingRef.trim(), phone: phone.trim() });
  };

  const booking = statusQuery.data;

  return (
    <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>Track Your Booking</CardTitle>
          <CardDescription>
            Enter your booking reference and phone number to check status or cancel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLookup} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="bookingRef">Booking Reference</Label>
              <Input
                id="bookingRef"
                required
                placeholder="e.g. LP-A1B2C3"
                value={bookingRef}
                onChange={(e) => setBookingRef(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                required
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={statusQuery.isFetching}>
              {statusQuery.isFetching ? "Checking..." : "Check Status"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {statusQuery.error && (
        <Card>
          <CardContent className="py-4 text-sm text-destructive">
            {statusQuery.error.message}
          </CardContent>
        </Card>
      )}

      {booking && (
        <Card>
          <CardHeader>
            <CardTitle>{booking.residentName}</CardTitle>
            <CardDescription>
              Reference: {booking.bookingRef} · Status: {booking.status}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>Move-in Date: {new Date(booking.moveInDate).toLocaleDateString()}</p>
            {booking.status === "PENDING" && submitted && (
              <Button
                variant="destructive"
                size="sm"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(submitted)}
              >
                {cancelMutation.isPending ? "Cancelling..." : "Cancel Booking"}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
