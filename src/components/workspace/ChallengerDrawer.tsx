"use client";

import { useState, useEffect, useRef } from "react";
import {
  Loader2,
  Maximize2,
  MessageSquareWarning,
  Minimize2,
  Send,
  X,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import { readApiJson } from "@/lib/http";
import { PILLAR_TITLES } from "@/lib/pillars/definitions";

interface ChatMsg {
  id: string;
  role: string;
  content: string;
}

interface ChallengerDrawerProps {
  conceptId: string;
  pillarNumber: number;
  open: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  "Attack my biggest blind spot on this pillar.",
  "Stress-test my founder assumptions against the raw evidence.",
  "Should I shift the monetization model or goals based on this evidence?",
  "What concrete proof would change this score by +15 points?",
];

export function ChallengerDrawer({
  conceptId,
  pillarNumber,
  open,
  onClose,
}: ChallengerDrawerProps) {
  const { isMobile } = useDevice();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [wide, setWide] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || pillarNumber < 1) return;
    setLoading(true);
    fetch(`/api/concepts/${conceptId}/pillars/${pillarNumber}/chat`)
      .then((r) => r.json())
      .then((json) => setMessages(json.messages || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [conceptId, pillarNumber, open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  if (!open) return null;

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending || pillarNumber < 1) return;
    setSending(true);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `opt-${Date.now()}`, role: "user", content: trimmed },
    ]);

    try {
      const res = await fetch(
        `/api/concepts/${conceptId}/pillars/${pillarNumber}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: trimmed }),
        }
      );
      const json = await readApiJson<{ messages?: ChatMsg[] }>(
        res,
        "Could not get challenger response."
      );
      if (json.messages) {
        setMessages(json.messages);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Could not get challenger response.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <aside
      className={
        isMobile
          ? "fixed inset-0 z-50 flex h-[100dvh] w-full max-w-full flex-col overflow-x-hidden overscroll-contain bg-white"
          : `sticky top-14 flex h-[calc(100vh-3.5rem)] shrink-0 flex-col border-l border-slate-200 bg-white transition-all ${
              wide ? "w-full sm:w-[540px]" : "w-full sm:w-[370px]"
            }`
      }
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <MessageSquareWarning className="h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 sm:text-xs">
              AI Devil&apos;s Advocate
            </div>
            <div className="truncate text-[11px] text-slate-500">
              Pillar {pillarNumber}: {PILLAR_TITLES[pillarNumber]}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!isMobile && (
            <button
              type="button"
              onClick={() => setWide((w) => !w)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
              title={wide ? "Compact width" : "Expand drawer"}
            >
              {wide ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 sm:h-7 sm:w-7"
            title="Close challenger drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-xs sm:p-4">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-slate-600 break-words">
            <p className="font-medium text-slate-800">
              Push back on findings or test your counter-thesis.
            </p>
            <p>
              The Devil&apos;s Advocate reads this pillar&apos;s raw evidence, your
              founder notes, and open red flags. Try one of these:
            </p>
            <div className="space-y-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="block min-h-[40px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-xs break-words text-slate-700 hover:border-blue-300 hover:bg-blue-50/40"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg p-3 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
                m.role === "user"
                  ? "ml-4 bg-blue-700 text-white sm:ml-6"
                  : "mr-2 border border-slate-200 bg-slate-50 text-slate-800 sm:mr-4"
              }`}
            >
              {m.content}
            </div>
          ))
        )}
        {sending && (
          <div className="mr-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-500 sm:mr-4">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Stress-testing your point...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="pb-safe border-t border-slate-200 bg-white p-3">
        <div className="flex min-w-0 gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Push back on a finding or ask a tough question..."
            className="min-w-0 flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none sm:text-xs"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => sendMessage(input)}
            className="flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 sm:h-auto sm:w-auto sm:p-2.5"
            title="Send"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
