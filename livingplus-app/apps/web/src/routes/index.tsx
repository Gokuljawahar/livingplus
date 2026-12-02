import { Button } from "@livingplus-app/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@livingplus-app/ui/components/card";
import { Input } from "@livingplus-app/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, MapPin, Search, Users } from "lucide-react";
import { useState } from "react";

import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/")({
  component: DiscoveryPage,
});

function DiscoveryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [city, setCity] = useState("");
  const [genderPolicy, setGenderPolicy] = useState("ALL");

  const propertiesQuery = useQuery(
    trpc.public.properties.queryOptions({
      q: searchQuery || undefined,
      city: city || undefined,
      genderPolicy: genderPolicy === "ALL" ? undefined : genderPolicy,
    }),
  );

  const properties = propertiesQuery.data ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8">
      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Find Your Next PG & Co-living Stay</h1>
          <p className="text-sm text-muted-foreground">
            Verified properties, live bed availability, VibeCheck roommate matching, and instant
            booking locks.
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              placeholder="Search by PG name, locality, or address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <Input
            placeholder="City (e.g. Chennai)"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <select
            value={genderPolicy}
            onChange={(e) => setGenderPolicy(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            <option value="ALL">All Genders</option>
            <option value="ANY">Co-ed / Any</option>
            <option value="MEN">Men Only</option>
            <option value="WOMEN">Women Only</option>
          </select>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {propertiesQuery.isLoading
              ? "Loading properties..."
              : `${properties.length} Properties Available`}
          </h2>
          <Link to="/list-your-pg">
            <Button variant="outline" size="sm">
              List Your PG
            </Button>
          </Link>
        </div>

        {properties.length === 0 && !propertiesQuery.isLoading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No active PG properties match your filters yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {properties.map((pg) => (
              <Card key={pg.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{pg.name}</CardTitle>
                      <CardDescription className="mt-1 flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {pg.locality}, {pg.city}
                      </CardDescription>
                    </div>
                    <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                      {pg.genderPolicy}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Building2 className="size-4" />
                      {pg.totalRooms} rooms
                    </span>
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="size-4" />
                      {pg.availableBeds} / {pg.totalBeds} beds free
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t pt-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Starting from</p>
                      <p className="text-base font-semibold">
                        {pg.startingRent !== null
                          ? `₹${pg.startingRent.toLocaleString("en-IN")}/mo`
                          : "Contact"}
                      </p>
                    </div>
                    <Link to="/pg/$slugOrId" params={{ slugOrId: pg.slug || pg.id }}>
                      <Button size="sm">View & Book</Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
