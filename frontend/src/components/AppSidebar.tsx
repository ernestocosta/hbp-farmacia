import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  ClipboardList,
  Pill,
  TestTubeDiagonal,
  FileBarChart,
  LogOut,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, UserRole } from "@/contexts/AuthContext";

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
};

const items: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/uso", label: "Uso de Antibioticos", icon: ClipboardList },
  { to: "/antibioticos", label: "Cadastro de Antibioticos", icon: Pill },
  { to: "/tiras", label: "Dispensacao de Tiras", icon: TestTubeDiagonal },
  { to: "/relatorios", label: "Relatorios", icon: FileBarChart },
];

const PERFIL_LABEL: Record<UserRole, string> = {
  ADMIN: "Administrador",
  FARMACIA: "Farmaceutico",
  EDITOR: "Editor",
  VISUALIZADOR: "Visualizador",
};

/* Aba da barra superior (desktop) */
function TopTab({
  to,
  label,
  icon: Icon,
  active,
}: {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 px-3 text-[13px] 2xl:text-sm whitespace-nowrap border-b-2 border-t-2 border-t-transparent transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        active
          ? "border-b-primary text-foreground font-semibold"
          : "border-b-transparent text-muted-foreground hover:text-foreground hover:bg-muted/70",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active && "text-primary")} />
      <span>{label}</span>
    </Link>
  );
}

/**
 * Barra superior (desktop): substitui a antiga sidebar lateral.
 * Bloco verde BP com o logo à esquerda, abas no centro, usuário à direita.
 */
export function AppTopBar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();

  return (
    <header className="hidden md:flex sticky top-0 z-30 h-16 items-stretch border-b bg-card">
      <Link
        to="/"
        className="flex items-center gap-2.5 px-5 bg-primary text-primary-foreground shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        aria-label="Farmacia — ir para o Dashboard"
      >
        <img src="/logo-bp3.png" alt="" className="h-8 w-auto object-contain" />
        <div className="leading-tight hidden 2xl:block">
          <div className="font-semibold text-[15px]">Farmacia</div>
          <div className="text-[11px] opacity-90">Controle Hospitalar</div>
        </div>
      </Link>

      <nav className="flex-1 flex items-stretch gap-0.5 px-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Navegacao principal">
        {items.map((it) => (
          <TopTab
            key={it.to}
            to={it.to}
            label={it.label}
            icon={it.icon}
            active={it.exact ? path === it.to : path.startsWith(it.to)}
          />
        ))}
        {user?.perfil === "ADMIN" && (
          <TopTab to="/usuarios" label="Usuarios" icon={User} active={path.startsWith("/usuarios")} />
        )}
      </nav>

      <div className="flex items-center pl-3 pr-5 shrink-0">
        <TopBarUser />
      </div>
    </header>
  );
}

/** Mantido por compatibilidade: agora renderiza a barra superior. */
export const AppSidebar = AppTopBar;

export function MobileTopNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { logout, user } = useAuth();

  return (
    <div className="md:hidden sticky top-0 z-30 border-b bg-card">
      <div className="flex items-center gap-2 px-3 h-12 bg-primary text-primary-foreground">
        <img src="/logo-bp3.png" alt="" className="h-6 w-auto object-contain" />
        <span className="font-semibold text-sm">Farmacia</span>
      </div>
      <div className="overflow-x-auto">
        <div className="flex items-center gap-1 p-2 min-w-max">
          {items.map((it) => {
            const active = it.exact ? path === it.to : path.startsWith(it.to);
            const Icon = it.icon;

            return (
              <Link
                key={it.to}
                to={it.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 min-h-11 text-xs whitespace-nowrap",
                  active ? "bg-accent text-accent-foreground font-semibold" : "text-foreground/70 hover:bg-muted",
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", active && "text-primary")} />
                {it.label}
              </Link>
            );
          })}

          {user?.perfil === "ADMIN" && (
            <Link
              to="/usuarios"
              aria-current={path.startsWith("/usuarios") ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 min-h-11 text-xs whitespace-nowrap",
                path.startsWith("/usuarios")
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "text-foreground/70 hover:bg-muted",
              )}
            >
              <User className="h-3.5 w-3.5" />
              Usuarios
            </Link>
          )}

          {user && (
            <button
              onClick={logout}
              className="flex items-center gap-1.5 rounded-md px-3 min-h-11 text-xs text-foreground/60 hover:bg-destructive/10 hover:text-destructive whitespace-nowrap ml-2 border-l pl-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TopBarUser() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="hidden md:flex items-center gap-3">
      <div className="flex items-center gap-2">
        <div className="h-8 w-8 rounded-full bg-accent text-primary grid place-items-center shrink-0">
          <User className="h-4 w-4" />
        </div>
        <div className="leading-tight hidden 2xl:block">
          <div className="text-xs font-medium">{user.nome || user.usuario}</div>
          <div className="text-[10px] text-muted-foreground">{PERFIL_LABEL[user.perfil]}</div>
        </div>
      </div>
      <button
        onClick={logout}
        className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-destructive/10 hover:text-destructive transition-colors"
        title="Sair do sistema"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sair
      </button>
    </div>
  );
}
