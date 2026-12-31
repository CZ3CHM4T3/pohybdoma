"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2, Sparkles, Video as VideoIcon, CheckCircle2, UserPlus, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type InviteInfo = { valid: boolean; name?: string; already_linked?: boolean };

export default function PozvankaPage() {
  const supabase = createClient();
  const params = useParams();
  const token = Array.isArray(params.token) ? params.token[0] : (params.token as string);

  const [phase, setPhase] = useState<"loading" | "invalid" | "anon" | "ready" | "activating" | "done" | "error">("loading");
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  // Načti pozvánku + stav přihlášení.
  useEffect(() => {
    (async () => {
      if (!token) { setPhase("invalid"); return; }
      const { data, error } = await supabase.rpc("get_client_invite", { p_token: token });
      const i = (data ?? null) as InviteInfo | null;
      if (error || !i?.valid) { setInfo(i); setPhase("invalid"); return; }
      setInfo(i);
      const { data: au } = await supabase.auth.getUser();
      if (!au.user) { setPhase("anon"); return; }
      setEmail(au.user.email ?? null);
      setPhase("ready");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function activate() {
    setPhase("activating");
    const { data, error } = await supabase.rpc("redeem_client_invite", { p_token: token });
    if (error || data !== "ok") { setPhase("error"); return; }
    setPhase("done");
  }

  async function switchAccount() {
    await supabase.auth.signOut();
    window.location.href = `/ucet?next=${encodeURIComponent(`/pozvanka/${token}`)}`;
  }

  const name = info?.name?.trim();
  const hello = name ? `Ahoj ${name}!` : "Ahoj!";

  if (phase === "loading") {
    return <Shell><Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-500" /></Shell>;
  }

  if (phase === "invalid") {
    return (
      <Shell>
        <h1 className="text-xl font-semibold text-brand-dark mb-2">Pozvánka neplatí</h1>
        <p className="text-sm text-gray-500 mb-5">
          Tahle pozvánka už nejspíš byla nahrazená novou, nebo je odkaz nekompletní.
          Napiš prosím Honzovi, pošle ti čerstvou.
        </p>
        <Link href="/" className="btn-outline">Zpět na web</Link>
      </Shell>
    );
  }

  if (phase === "done") {
    return (
      <Shell>
        <CheckCircle2 className="mx-auto mb-3 h-11 w-11 text-emerald-500" strokeWidth={1.8} />
        <h1 className="text-xl font-semibold text-brand-dark mb-2">Hotovo{name ? `, ${name}` : ""}! 🎉</h1>
        <p className="text-sm text-gray-500 mb-6">
          Máš svůj profil POHYB DOMA s <strong>VIP přístupem</strong>. Tvoje osobní videa od Honzy
          najdeš v sekci <strong>Moje videa</strong>.
        </p>
        <div className="flex flex-col gap-2">
          <Link href="/moje-videa" className="btn-primary inline-flex items-center justify-center gap-2">
            <VideoIcon className="h-4 w-4" /> Moje videa
          </Link>
          <Link href="/ucet" className="btn-outline">Můj účet</Link>
        </div>
      </Shell>
    );
  }

  if (phase === "anon") {
    return (
      <Shell>
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-amber-500" strokeWidth={1.8} />
        <h1 className="text-xl font-semibold text-brand-dark mb-2">{hello}</h1>
        <p className="text-sm text-gray-500 mb-6">
          Tahle pozvánka ti otevře <strong>tvůj profil POHYB DOMA</strong> s <strong>VIP přístupem</strong> –
          osobní videa od Honzy, celá knihovna, Mixér i skládání cvičení. Nejdřív se přihlas nebo si
          vytvoř účet, pak už to proběhne samo.
        </p>
        <div className="flex flex-col gap-2">
          <Link
            href={`/ucet?next=${encodeURIComponent(`/pozvanka/${token}`)}`}
            className="btn-primary inline-flex items-center justify-center gap-2"
          >
            <UserPlus className="h-4 w-4" /> Přihlásit se / vytvořit účet
          </Link>
        </div>
        <p className="mt-4 text-xs text-gray-400">
          Po přihlášení tě to vrátí sem a profil se aktivuje jedním klikem.
        </p>
      </Shell>
    );
  }

  // ready / activating / error (přihlášený)
  return (
    <Shell>
      <Sparkles className="mx-auto mb-3 h-10 w-10 text-amber-500" strokeWidth={1.8} />
      <h1 className="text-xl font-semibold text-brand-dark mb-2">{hello}</h1>
      <p className="text-sm text-gray-500 mb-5">
        Aktivuju ti <strong>VIP profil</strong> a propojím ho s tvojí kartou u Honzy – budeš mít
        svoje osobní videa přehledně na jednom místě.
      </p>
      {email && (
        <p className="mb-4 rounded-lg bg-brand-light px-3 py-2 text-xs text-gray-500">
          Přihlášený jako <strong className="text-brand-dark">{email}</strong>
        </p>
      )}
      {phase === "error" && (
        <p className="mb-4 text-sm font-medium text-red-600">
          Aktivace se teď nepovedla. Zkus to prosím znovu, nebo napiš Honzovi.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button
          onClick={activate}
          disabled={phase === "activating"}
          className="btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {phase === "activating" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          {phase === "activating" ? "Aktivuji…" : "Aktivovat můj profil"}
        </button>
        <button onClick={switchAccount} className="btn-outline inline-flex items-center justify-center gap-2">
          <LogIn className="h-4 w-4" /> Přihlásit se jako někdo jiný
        </button>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-brand-light flex items-center justify-center px-4 py-10">
      <div className="card p-8 text-center max-w-sm w-full">{children}</div>
    </div>
  );
}
