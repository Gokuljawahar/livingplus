import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/stay")({
  beforeLoad: () => {
    throw redirect({ to: "/resident" });
  },
});
