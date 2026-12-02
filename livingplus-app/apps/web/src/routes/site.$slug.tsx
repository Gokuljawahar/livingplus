import { Button } from "@livingplus-app/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@livingplus-app/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { trpc } from "@/utils/trpc";

export const Route = createFileRoute("/site/$slug")({
  component: PgMicrositePage,
});

function PgMicrositePage() {
  const { slug } = Route.useParams();
  const siteQuery = useQuery(trpc.public.siteBySlug.queryOptions({ slug }));
  const site = siteQuery.data;

  if (siteQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl p-8 text-sm text-muted-foreground">Loading PG site...</div>
    );
  }
  if (!site) {
    return <div className="mx-auto max-w-4xl p-8 text-sm text-destructive">PG site not found.</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{site.name}</CardTitle>
          <CardDescription>
            {site.tagline || `${site.propertyType} · ${site.locality}, ${site.city}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p>{site.description || site.address}</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/pg/$slugOrId" params={{ slugOrId: site.slug || site.id }}>
              <Button>View Rooms &amp; Book</Button>
            </Link>
            <Link to="/resident">
              <Button variant="outline">Resident Portal</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
