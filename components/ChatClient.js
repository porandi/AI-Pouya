"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";

const STORAGE_KEY = "private-chatbot-messages";

export default function ChatClient({ userEmail }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const updateLastAssistantMessage = (updater) => {
    setMessages((prev) => {
      if (!prev.length) return prev;
      const updated = [...prev];
      const lastIndex = updated.length - 1;
      const last = updated[lastIndex];
      if (!last || last.role !== "assistant") return prev;
      updated[lastIndex] = updater(last);
      return updated;
    });
  };

  const resetChat = () => {
    setMessages([]);
    setError("");
    localStorage.removeItem(STORAGE_KEY);
  };

  const handleStream = async (stream) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundaryIndex = buffer.indexOf("\n\n");
      while (boundaryIndex !== -1) {
        const rawEvent = buffer.slice(0, boundaryIndex).trim();
        buffer = buffer.slice(boundaryIndex + 2);

        if (rawEvent) {
          const lines = rawEvent.split("\n");
          let eventType = "message";
          let data = "";

          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              data += line.slice(5).trim();
            }
          }

          if (data) {
            const parsed = JSON.parse(data);

            if (eventType === "delta") {
              updateLastAssistantMessage((last) => ({
                ...last,
                content: `${last.content}${parsed}`,
              }));
            }

            if (eventType === "sources") {
              updateLastAssistantMessage((last) => ({
                ...last,
                sources: parsed,
              }));
            }

            if (eventType === "error") {
              setError(parsed?.message ?? "Streaming error");
            }
          }
        }

        boundaryIndex = buffer.indexOf("\n\n");
      }
    }
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    setError("");
    const outgoing = [...messages, { role: "user", content: trimmed }];
    setMessages([
      ...outgoing,
      { role: "assistant", content: "", sources: [] },
    ]);
    setInput("");
    setIsStreaming(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: outgoing }),
      });

      if (!response.ok || !response.body) {
        const message = await response.text();
        throw new Error(message || "Chat request failed");
      }

      await handleStream(response.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Request failed";
      setError(message);
      updateLastAssistantMessage((last) => ({
        ...last,
        content: last.content || "Something went wrong. Please try again.",
      }));
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-wide text-zinc-400">
              Private AI Chatbot
            </p>
            <h1 className="text-2xl font-semibold text-white">
              Google Keep Assistant
            </h1>
            <p className="text-sm text-zinc-400">
              Signed in as {userEmail}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetChat}
              className="rounded-full border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:border-zinc-500 hover:text-white"
            >
              Reset chat
            </button>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="rounded-full bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-200"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="flex-1 overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-dashed border-zinc-700 px-6 py-10 text-center text-sm text-zinc-400">
                  Ask anything about your notes, or try: "Summarize my latest
                  meeting notes."
                </div>
              )}

              {messages.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                      message.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-zinc-800 text-zinc-100"
                    }`}
                  >
                    <p>{message.content || (isStreaming ? "..." : "")}</p>
                    {message.role === "assistant" &&
                      Array.isArray(message.sources) &&
                      message.sources.length > 0 && (
                        <details className="mt-3 text-xs text-zinc-300">
                          <summary className="cursor-pointer text-zinc-400">
                            Sources
                          </summary>
                          <ul className="mt-2 space-y-1">
                            {message.sources.map((source, sourceIndex) => (
                              <li key={`${source.type}-${sourceIndex}`}>
                                {source.type === "url" ? (
                                  <a
                                    className="underline"
                                    href={source.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {source.title || source.url}
                                  </a>
                                ) : (
                                  <span>{source.filename || source.fileId}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-zinc-800 bg-zinc-950/60 px-6 py-4">
              {error && (
                <p className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {error}
                </p>
              )}
              <div className="flex gap-3">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={2}
                  placeholder="Ask a question about your notes..."
                  className="flex-1 resize-none rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={sendMessage}
                  disabled={!input.trim() || isStreaming}
                  className="h-12 rounded-full bg-blue-500 px-5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-blue-500/40"
                >
                  {isStreaming ? "Thinking..." : "Send"}
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                Press Enter to send, Shift+Enter for a new line.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
