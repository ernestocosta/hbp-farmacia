/**
 * Cliente HTTP para o backend Node/Postgres.
 * Substitui completamente o Supabase no frontend.
 * Todas as chamadas passam pelo backend autenticado.
 */

import { getSessionToken } from "@/contexts/AuthContext";

const BASE = "/api";

async function req<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const token = getSessionToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ mensagem: "Erro desconhecido" }));
    throw new Error(err.mensagem || `Erro ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  get:    <T>(path: string)                  => req<T>("GET",    path),
  post:   <T>(path: string, body: unknown)   => req<T>("POST",   path, body),
  put:    <T>(path: string, body: unknown)   => req<T>("PUT",    path, body),
  delete: <T>(path: string)                  => req<T>("DELETE", path),
};
