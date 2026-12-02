import { Link } from "@tanstack/react-router";

import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  const links = [
    { to: "/", label: "Discover PGs" },
    { to: "/bookings", label: "Track Booking" },
    { to: "/resident", label: "Resident Portal" },
    { to: "/dashboard", label: "Owner Console" },
    { to: "/list-your-pg", label: "List Your PG" },
    { to: "/ai", label: "AI Assistant" },
    { to: "/account", label: "Account" },
    { to: "/admin", label: "Admin" },
  ] as const;

  return (
    <header className="border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-row items-center justify-between px-4 py-2.5">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-lg font-bold tracking-tight">
            LivingPlus
          </Link>
          <nav className="hidden items-center gap-4 text-sm font-medium md:flex">
            {links.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="text-muted-foreground transition-colors hover:text-foreground [&.active]:text-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ModeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
