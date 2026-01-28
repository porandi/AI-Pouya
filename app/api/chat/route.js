import OpenAI from "openai";

import { getServerSession } from "next-auth";

import { authOptions } from "@/auth";

export const runtime = "nodejs";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const SYSTEM_PROMPT =
  "You are a private assistant for the owner of this app. Use the retrieved " +
  "Google Keep notes when relevant. If the notes contain relevant information, " +
  "prioritize them and cite sources. Otherwise, answer normally and clearly.";

function buildSources(finalResponse) {
  const sources = [];
  const outputItems = finalResponse?.output ?? [];

  for (const item of outputItems) {
    if (item.type !== "message") continue;
    const contentParts = item.content ?? [];
    for (const part of contentParts) {
      if (part.type !== "output_text") continue;
      const annotations = part.annotations ?? [];
      for (const annotation of annotations) {
        if (annotation.type === "file_citation") {
          sources.push({
            type: "file",
            fileId: annotation.file_id,
            filename: annotation.filename,
            index: annotation.index,
          });
        }
        if (annotation.type === "container_file_citation") {
          sources.push({
            type: "container_file",
            fileId: annotation.file_id,
            filename: annotation.filename,
            containerId: annotation.container_id,
          });
        }
        if (annotation.type === "url_citation") {
          sources.push({
            type: "url",
            title: annotation.title,
            url: annotation.url,
          });
        }
      }
    }
  }

  return sources;
}

function writeEvent(controller, encoder, event, data) {
  controller.enqueue(encoder.encode(`event: ${event}\n`));
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
}

export async function POST(request) {
  const session = await getServerSession(authOptions);
  const allowedEmail = process.env.ALLOWED_EMAIL;
  console.log("[chat] incoming request", {
    hasSession: Boolean(session?.user?.email),
    sessionEmail: session?.user?.email ?? null,
  });

  if (!session?.user?.email || session.user.email !== allowedEmail) {
    console.warn("[chat] unauthorized", {
      sessionEmail: session?.user?.email ?? null,
      allowedEmail,
    });
    return new Response("Unauthorized", { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    console.error("[chat] missing OPENAI_API_KEY");
    return new Response("Missing OPENAI_API_KEY", { status: 500 });
  }

  if (!process.env.VECTOR_STORE_ID) {
    console.error("[chat] missing VECTOR_STORE_ID");
    return new Response("Missing VECTOR_STORE_ID", { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const messages = Array.isArray(body?.messages) ? body.messages : null;

  if (!messages) {
    console.warn("[chat] invalid request body", { bodyType: typeof body });
    return new Response("Invalid request body", { status: 400 });
  }

  const input = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),
  ];

  const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
  console.log("[chat] starting OpenAI stream", {
    model,
    messageCount: messages.length,
  });

  const stream = openai.responses.stream(
    {
      model,
      input,
      tools: [
        {
          type: "file_search",
          vector_store_ids: [process.env.VECTOR_STORE_ID],
        },
      ],
    },
    { signal: request.signal },
  );

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === "response.output_text.delta") {
            writeEvent(controller, encoder, "delta", event.delta);
          }
        }

        const finalResponse = await stream.finalResponse();
        console.log("[chat] stream complete", {
          outputItems: finalResponse?.output?.length ?? 0,
        });
        const sources = buildSources(finalResponse);
        writeEvent(controller, encoder, "sources", sources);
        writeEvent(controller, encoder, "done", { ok: true });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unexpected error";
        console.error("[chat] stream error", message, error);
        writeEvent(controller, encoder, "error", { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
