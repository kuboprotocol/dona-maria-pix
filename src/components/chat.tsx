"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/card";
import { PixCard } from "@/components/pix-card";
import { cn } from "@/lib/utils";
import type { PublicOrder } from "@/lib/public";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  charge?: PublicOrder | null;
}

const FIRST: ChatMsg = {
  role: "assistant",
  content:
    "Oi! Eu sou a Vertal 💜 Me conta do seu negócio do seu jeito: o que você vende e quanto custa cada coisa. Eu monto sua lojinha com link e Pix na hora.",
};

function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all font-medium text-violet-300 underline">
            {p}
          </a>
        ) : /^\*\*/.test(p) ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function Chat({
  slug,
  initial,
  suggestions,
  onChange,
}: {
  slug: string | null;
  initial?: ChatMsg[];
  suggestions: string[];
  onChange?: () => void;
}) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<ChatMsg[]>(initial?.length ? initial : [FIRST]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  async function send(message: string) {
    const m = message.trim();
    if (!m || busy) return;
    setText("");
    setMsgs((x) => [...x, { role: "user", content: m }]);
    setBusy(true);
    try {
      const r = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: m, slug }),
      });
      const j = await r.json();
      setMsgs((x) => [...x, { role: "assistant", content: j.reply ?? j.error ?? "Ops!", charge: j.charge ?? null }]);
      if (j.createdStore && j.slug) {
        setTimeout(() => router.push(`/painel/${j.slug}`), 2600);
      }
      onChange?.();
    } catch {
      setMsgs((x) => [...x, { role: "assistant", content: "Fiquei sem conexão. Pode mandar de novo?" }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="chat-scroll flex-1 space-y-3 overflow-y-auto p-4" data-testid="chat-log">
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex gap-2", m.role === "user" ? "justify-end" : "justify-start")}>
            {m.role === "assistant" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-violet-200">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div className={cn("max-w-[85%] space-y-2", m.role === "user" && "items-end")}>
              <div
                className={cn(
                  "animate-pop whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  m.role === "user"
                    ? "rounded-br-md bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white"
                    : "rounded-bl-md border border-white/10 bg-white/[0.06] text-foreground",
                )}
              >
                <Linkify text={m.content} />
              </div>
              {m.charge && <PixCard initial={m.charge} compact />}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 pl-9 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Vertal está montando...
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              disabled={busy}
              className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-violet-100 transition hover:border-primary/50 hover:bg-primary/10"
            >
              {s.length > 60 ? s.slice(0, 58) + "…" : s}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Escreva como no WhatsApp…"
            aria-label="Mensagem"
            data-testid="chat-input"
          />
          <Button type="submit" size="icon" disabled={busy || !text.trim()} aria-label="Enviar">
            <SendHorizontal className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
