import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export type UserRole = "ADMIN" | "FARMACIA" | "EDITOR" | "VISUALIZADOR";

export interface AuthUser {
  id: string;
  usuario: string;
  nome: string;
  perfil: UserRole;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (usuario: string, senha: string) => Promise<{ error?: string }>;
  logout: () => void;
  can: (action: "editar" | "excluir" | "cadastrar" | "relatorios") => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

const SESSION_KEY = "farmacia_session";
const TOKEN_KEY   = "farmacia_token";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]         = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) setUser(JSON.parse(raw) as AuthUser);
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = async (usuario: string, senha: string): Promise<{ error?: string }> => {
    if (!usuario.trim() || !senha.trim())
      return { error: "Usuario e senha sao obrigatorios." };

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario: usuario.trim(), senha }),
        credentials: "same-origin",
      });

      const payload = await res.json();

      if (!res.ok)
        return { error: payload?.mensagem || "Usuario ou senha invalidos." };

      const authUser: AuthUser = {
        id:      payload.id,
        usuario: payload.usuario,
        nome:    payload.nome,
        perfil:  payload.perfil as UserRole,
      };

      sessionStorage.setItem(SESSION_KEY, JSON.stringify(authUser));
      sessionStorage.setItem(TOKEN_KEY, payload.token);
      setUser(authUser);
      return {};
    } catch {
      return { error: "Erro de conexao. Tente novamente." };
    }
  };

  const logout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    setUser(null);
    fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  };

  const can = (action: "editar" | "excluir" | "cadastrar" | "relatorios"): boolean => {
    if (!user) return false;
    switch (action) {
      case "relatorios": return true;
      case "cadastrar":
      case "editar":     return user.perfil === "ADMIN" || user.perfil === "FARMACIA" || user.perfil === "EDITOR";
      case "excluir":    return user.perfil === "ADMIN";
      default:           return false;
    }
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve ser usado dentro de AuthProvider");
  return ctx;
}

/** Retorna o token JWT armazenado na sessao, para enviar ao backend */
export function getSessionToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}