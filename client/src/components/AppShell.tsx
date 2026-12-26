import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarRange, LayoutDashboard, RefreshCw, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const NAV = [
  { href: "/", label: "Monitor", icon: LayoutDashboard },
  { href: "/dia-a-dia", label: "Dia a dia", icon: CalendarRange },
  { href: "/equipe", label: "Programação de extras", icon: Users },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  return path.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const queryClient = useQueryClient();
  const { operator, setOperator } = useOperatorContext();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(operator);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    window.setTimeout(() => setRefreshing(false), 600);
  }

  const isMonitor = location === "/";

  return (
    <div className={cn("min-h-screen pb-20 md:pb-0", isMonitor ? "bg-transparent" : "bg-mist")}>
      <header
        className={cn(
          "sticky top-0 z-40 text-white shadow-[0_1px_0_rgba(255,255,255,0.06)]",
          isMonitor ? "bg-navy/90 backdrop-blur-md" : "bg-navy"
        )}
      >
        <div className="container flex h-14 items-center gap-3 md:h-16">
          <Link href="/" className="flex items-center gap-3">
            <img src="/epr-logo.png" alt="EPR Litoral Pioneiro" className="h-7 w-auto shrink-0 rounded-sm md:h-8" />
            <span className="h-8 w-px bg-white/20" />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[12px] font-semibold sm:text-[13px]">Edenise Guzatti</span>
              <span className="truncate text-[9px] text-white/60 sm:text-[10px]">
                coordenadora de arrecadação / CCT / Trânsito
              </span>
            </span>
          </Link>

          <nav className="ml-auto hidden items-center gap-1 md:flex">
            {NAV.map(item => {
              const active = isActive(location, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                    active ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                  {active && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-green" />}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1 md:ml-3">
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
              aria-label="Atualizar dados"
            >
              <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            </button>
            <button
              type="button"
              onClick={() => {
                setName(operator);
                setOpen(true);
              }}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/12">
                <UserRound className="h-4 w-4" />
              </span>
              <span className="hidden max-w-[130px] truncate text-xs font-medium sm:block">
                {operator || "Quem está lançando?"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="container py-4 md:py-6">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {NAV.map(item => {
            const active = isActive(location, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex max-w-[140px] flex-col items-center gap-1 px-0.5 py-2.5 text-center text-[10px] font-medium leading-[1.1] transition",
                  active ? "text-navy" : "text-ink-soft"
                )}
              >
                <span className={cn("rounded-lg px-3 py-1", active && "bg-green-soft")}>
                  <item.icon className={cn("h-5 w-5", active ? "text-green-dark" : "text-ink-soft")} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Quem está lançando?</DialogTitle>
            <DialogDescription>
              O nome aparece no registro de cada atualização, para a equipe saber quem lançou cada hora.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Seu nome"
            maxLength={80}
            onKeyDown={event => {
              if (event.key === "Enter") {
                setOperator(name);
                setOpen(false);
              }
            }}
          />
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                setOperator(name);
                setOpen(false);
              }}
            >
              Salvar nome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
