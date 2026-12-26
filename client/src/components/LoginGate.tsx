import { useState, type FormEvent, type ReactNode } from "react";
import { LockKeyhole, LogIn } from "lucide-react";

const STORAGE_KEY = "epr-sjp-auth";
const norm = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const LOGINS = ["eprsjp"];
const PASSWORDS = ["edenise", "edeniseguzatti"];

function isAuthed() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "ok";
  } catch {
    return false;
  }
}

export function LoginGate({ children }: { children: ReactNode }) {
  // No servidor de desenvolvimento a tela de acesso é liberada para as capturas de tela.
  const [authed, setAuthed] = useState(() => import.meta.env.DEV || isAuthed());
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (authed) return <>{children}</>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const okLogin = LOGINS.includes(norm(login));
    const okPassword = PASSWORDS.includes(norm(password));
    if (okLogin && okPassword) {
      try {
        window.localStorage.setItem(STORAGE_KEY, "ok");
      } catch {
        /* ignore */
      }
      setAuthed(true);
      return;
    }
    setError("Login ou senha incorretos.");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[url('/hero-toll-max.jpg')] bg-cover bg-center px-4 py-10">
      <div className="absolute inset-0 bg-[#0b2a45]/70" />
      <form
        onSubmit={submit}
        className="relative w-full max-w-sm rounded-2xl bg-white/95 p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] backdrop-blur"
      >
        <div className="flex items-center gap-3">
          <img src="/epr-logo.png" alt="EPR" className="h-10 w-auto" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">EPR · Litoral Pioneiro</p>
            <h1 className="text-lg font-bold leading-tight text-navy">PP01 São José dos Pinhais</h1>
          </div>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-ink-soft">
          <LockKeyhole className="h-3.5 w-3.5" /> Previsão on-line · acesso restrito
        </p>

        <label className="mt-4 block text-[11px] font-semibold uppercase tracking-wide text-ink-soft" htmlFor="login">
          Login
        </label>
        <input
          id="login"
          value={login}
          onChange={event => {
            setLogin(event.target.value);
            setError(null);
          }}
          autoComplete="username"
          className="mt-1 w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm font-semibold text-navy outline-none focus:border-green-dark"
          placeholder="EPR SJP"
        />

        <label className="mt-3 block text-[11px] font-semibold uppercase tracking-wide text-ink-soft" htmlFor="senha">
          Senha
        </label>
        <input
          id="senha"
          type="password"
          value={password}
          onChange={event => {
            setPassword(event.target.value);
            setError(null);
          }}
          autoComplete="current-password"
          className="mt-1 w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm font-semibold text-navy outline-none focus:border-green-dark"
          placeholder="•••••••"
        />

        {error && <p className="mt-3 rounded-md bg-[#fdeceb] px-2.5 py-1.5 text-xs font-semibold text-[#a8251a]">{error}</p>}

        <button
          type="submit"
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white transition hover:bg-navy-800"
        >
          <LogIn className="h-4 w-4" /> Entrar
        </button>
        <p className="mt-3 text-center text-[10px] text-ink-soft">Edenise Guzatti · Coordenação de arrecadação / CCT / Trânsito</p>
      </form>
    </div>
  );
}
