import { useState, useEffect, useRef, FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { gsap } from "gsap";
import { Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);

  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  // Entrada curta: cartão sobe, cabeçalho e campos em cascata (~1s).
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        reduce: "(prefers-reduced-motion: reduce)",
      },
      (ctx) => {
        root.classList.remove("is-animating");
        const { reduce } = ctx.conditions as { motion: boolean; reduce: boolean };
        if (reduce) return;
        gsap
          .timeline({ defaults: { ease: "power3.out" } })
          .from(".login-container", { y: 24, autoAlpha: 0, scale: 0.985, duration: 0.6, clearProps: "transform" })
          .from(".login-header > *", { y: 10, autoAlpha: 0, duration: 0.45, stagger: 0.06 }, "-=0.3")
          .from(".login-field, .login-button, .login-footer", { y: 8, autoAlpha: 0, duration: 0.4, stagger: 0.06 }, "-=0.25");
      },
      root,
    );
    return () => mm.revert();
  }, []);

  // Tremida curta quando o login falha.
  useEffect(() => {
    if (!erro || !pageRef.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const card = pageRef.current.querySelector(".login-container");
    if (card) gsap.fromTo(card, { x: 0 }, { x: 6, duration: 0.06, repeat: 5, yoyo: true, ease: "none", clearProps: "x" });
  }, [erro]);

  if (user) {
    navigate({ to: "/" });
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    setErro("");

    if (!usuario.trim()) {
      setErro("Informe o usuario.");
      return;
    }

    if (!senha.trim()) {
      setErro("Informe a senha.");
      return;
    }

    setCarregando(true);

    const result = await login(usuario, senha);

    setCarregando(false);

    if (result.error) {
      setErro(result.error);
      setSenha("");
    } else {
      navigate({ to: "/" });
    }
  };

  return (
    <div className="login-page is-animating" ref={pageRef}>
      <div className="login-container">
        <div className="login-header">
          <img src="/logo-bp3.png" alt="Beneficente Portuguesa do Pará" className="login-logo-img" />

          <h1 className="login-title">Farmacia Hospitalar</h1>

          <p className="login-subtitle">Controle de Antibioticos e Insumos</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form" noValidate>
          <div className="login-field">
            <label htmlFor="usuario" className="login-label">
              Usuario
            </label>

            <input
              id="usuario"
              type="text"
              autoComplete="username"
              autoFocus
              className="login-input"
              value={usuario}
              onChange={(e) => {
                setUsuario(e.target.value);

                if (erro) setErro("");
              }}
              disabled={carregando}
              placeholder="Usuario do SoulMV"
            />
          </div>

          <div className="login-field">
            <label htmlFor="senha" className="login-label">
              Senha
            </label>

            <input
              id="senha"
              type="password"
              autoComplete="current-password"
              className="login-input"
              value={senha}
              onChange={(e) => {
                setSenha(e.target.value);

                if (erro) setErro("");
              }}
              disabled={carregando}
              placeholder="Senha do SoulMV"
            />
          </div>

          {erro && (
            <div className="login-error" role="alert">
              {erro}
            </div>
          )}

          <button type="submit" className="login-button" disabled={carregando}>
            {carregando ? "Verificando..." : "Entrar"}
          </button>
        </form>

        <div className="login-footer">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Use o mesmo usuario e senha do SoulMV.
        </div>
      </div>
    </div>
  );
}
