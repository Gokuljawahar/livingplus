import { VIBE_QUESTIONS } from "@livingplus-app/shared";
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

export const Route = createFileRoute("/pg/$slugOrId")({
  component: PropertyDetailPage,
});

function PropertyDetailPage() {
  const { slugOrId } = Route.useParams();
  const propertyQuery = useQuery(trpc.public.propertyBySlugOrId.queryOptions({ slugOrId }));
  const property = propertyQuery.data;

  const [selectedBedId, setSelectedBedId] = useState<string>("");
  const [residentName, setResidentName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [vibeAnswers, setVibeAnswers] = useState<Record<string, number>>({});

  const vibeMutation = useMutation(trpc.public.vibeCheck.mutationOptions());
  const bookingMutation = useMutation(
    trpc.booking.create.mutationOptions({
      onSuccess: (data) => {
        toast.success(`Booking requested! Reference: ${data?.bookingRef ?? "Confirmed"}`);
        setResidentName("");
        setPhone("");
        setEmail("");
        setNotes("");
        propertyQuery.refetch();
      },
      onError: (err) => {
        toast.error(err.message);
      },
    }),
  );

  if (propertyQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-8 text-sm text-muted-foreground">Loading property...</div>
    );
  }

  if (!property) {
    return (
      <div className="mx-auto max-w-5xl p-8 text-sm text-destructive">Property not found.</div>
    );
  }

  const handleBook = (e: FormEvent) => {
    e.preventDefault();
    bookingMutation.mutate({
      propertyId: property.id,
      bedId: selectedBedId || undefined,
      residentName,
      phone,
      email: email || undefined,
      moveInDate: new Date(moveInDate),
      notes: notes || undefined,
      vibeAnswers: Object.keys(vibeAnswers).length > 0 ? vibeAnswers : undefined,
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-bold">{property.name}</h1>
          <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
            {property.genderPolicy}
          </span>
          <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
            {property.propertyType}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {property.address}, {property.locality}, {property.city}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {property.description && <p className="text-sm">{property.description}</p>}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              property.latitude && property.longitude
                ? `${property.latitude},${property.longitude}`
                : `${property.name}, ${property.address}, ${property.city}`,
            )}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium underline"
          >
            View on Google Maps
          </a>
        </div>
        {property.amenities.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {property.amenities.map((a) => (
              <span key={a} className="rounded bg-muted px-2 py-0.5 text-xs">
                {a}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Rooms & Available Beds</CardTitle>
              <CardDescription>
                Select an available bed to pre-fill your booking request.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {property.rooms.length === 0 ? (
                <p className="text-sm text-muted-foreground">No rooms listed yet.</p>
              ) : (
                property.rooms.map((room) => (
                  <div key={room.id} className="rounded-lg border p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold">
                          Room {room.roomNumber} ({room.roomType})
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {room.hasAc ? "AC" : "Non-AC"} ·{" "}
                          {room.foodIncluded ? "Food Included" : "Food Optional"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">
                          ₹{room.monthlyRent.toLocaleString("en-IN")}/mo
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Deposit: ₹{room.depositAmount.toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {room.beds.map((bed) => {
                        const available = bed.status === "AVAILABLE";
                        const selected = selectedBedId === bed.id;
                        return (
                          <Button
                            key={bed.id}
                            type="button"
                            size="sm"
                            variant={selected ? "default" : available ? "outline" : "ghost"}
                            disabled={!available}
                            onClick={() => setSelectedBedId(bed.id)}
                          >
                            {bed.label} ({bed.status})
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>VibeCheck Roommate Compatibility</CardTitle>
              <CardDescription>
                Answer a few quick lifestyle questions to check your match score.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {VIBE_QUESTIONS.slice(0, 4).map((q) => (
                <div key={q.id} className="space-y-1.5">
                  <Label>{q.question}</Label>
                  <div className="flex flex-wrap gap-2">
                    {q.options.map((opt) => (
                      <Button
                        key={opt.value}
                        type="button"
                        size="sm"
                        variant={vibeAnswers[q.id] === opt.value ? "default" : "outline"}
                        onClick={() => setVibeAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                disabled={vibeMutation.isPending || Object.keys(vibeAnswers).length === 0}
                onClick={() =>
                  vibeMutation.mutate({
                    propertyId: property.id,
                    answers: vibeAnswers,
                  })
                }
              >
                Check Compatibility
              </Button>
              {vibeMutation.data && (
                <div className="rounded-md border p-3 text-sm">
                  {vibeMutation.data.score !== null ? (
                    <>
                      <p className="font-semibold">
                        Match Score: {vibeMutation.data.score}% (compared with{" "}
                        {vibeMutation.data.compared} residents)
                      </p>
                      {vibeMutation.data.reasons.map((r) => (
                        <p key={r} className="text-muted-foreground">
                          • {r}
                        </p>
                      ))}
                    </>
                  ) : (
                    <p className="text-muted-foreground">
                      Not enough resident VibeCheck profiles yet.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Request a Bed</CardTitle>
            <CardDescription>Hold a bed with an instant booking reference.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBook} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="residentName">Full Name</Label>
                <Input
                  id="residentName"
                  required
                  value={residentName}
                  onChange={(e) => setResidentName(e.target.value)}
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
              <div className="space-y-1">
                <Label htmlFor="email">Email (optional)</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="moveInDate">Move-in Date</Label>
                <Input
                  id="moveInDate"
                  type="date"
                  required
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Input id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={bookingMutation.isPending}>
                {bookingMutation.isPending ? "Submitting..." : "Submit Booking Request"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
