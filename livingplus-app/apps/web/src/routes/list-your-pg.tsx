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
import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/list-your-pg")({
  component: ListYourPgPage,
});

function ListYourPgPage() {
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [propertyName, setPropertyName] = useState("");
  const [city, setCity] = useState("Chennai");
  const [locality, setLocality] = useState("");
  const [startingRent, setStartingRent] = useState("");

  const leadMutation = useMutation(
    trpc.public.createOwnerLead.mutationOptions({
      onSuccess: () => {
        toast.success("Thank you! Our onboarding team will reach out shortly.");
        setOwnerName("");
        setPhone("");
        setEmail("");
        setPropertyName("");
        setLocality("");
        setStartingRent("");
      },
      onError: (err) => toast.error(err.message),
    }),
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    leadMutation.mutate({
      ownerName,
      phone,
      email: email || undefined,
      propertyName,
      city,
      locality,
      startingRent: startingRent ? Number(startingRent) : undefined,
    });
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>List Your PG on LivingPlus</CardTitle>
          <CardDescription>
            Submit your property details and our concierge team will help you go live with digital
            onboarding, rent tracking, and VibeCheck matching.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ownerName">Owner Name</Label>
                <Input
                  id="ownerName"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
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
              <Label htmlFor="propertyName">Property Name</Label>
              <Input
                id="propertyName"
                required
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="city">City</Label>
                <Input id="city" required value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="locality">Locality</Label>
                <Input
                  id="locality"
                  required
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="startingRent">Starting Monthly Rent (₹, optional)</Label>
              <Input
                id="startingRent"
                type="number"
                value={startingRent}
                onChange={(e) => setStartingRent(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={leadMutation.isPending}>
              {leadMutation.isPending ? "Submitting..." : "Submit Property Inquiry"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
