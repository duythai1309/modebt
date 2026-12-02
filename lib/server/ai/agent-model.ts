import type {
  ChatCompletionMessage,
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import type { Ai } from "./client";

/** Vòng 16: mức suy nghĩ của agent. OpenAI chỉ cho reasoning + gọi công cụ qua Responses API
 * (chat.completions trả 400), nên khi bật reasoning thì đi đường Responses. "none" = như cũ. */
export function agentReasoning(): "none" | "low" | "medium" {
  const v = process.env.OPENAI_AGENT_REASONING?.trim();
  return v === "none" || v === "medium" ? v : "low";
}

type Call = { id: string; name: string; arguments: string };

/** Chat-format history → Responses input items (no reasoning items are replayed; store:false). */
export function toResponsesInput(messages: ChatCompletionMessageParam[]) {
  const input: Record<string, unknown>[] = [];
  const text = (c: unknown) =>
    typeof c === "string"
      ? c
      : Array.isArray(c)
        ? c.map((p) => (p as { text?: string }).text ?? "").join("")
        : "";
  for (const m of messages) {
    if (m.role === "tool")
      input.push({
        type: "function_call_output",
        call_id: m.tool_call_id,
        output: text(m.content),
      });
    else if (m.role === "assistant") {
      const content = text(m.content);
      if (content) input.push({ role: "assistant", content });
      for (const c of m.tool_calls ?? [])
        if (c.type === "function")
          input.push({
            type: "function_call",
            call_id: c.id,
            name: c.function.name,
            arguments: c.function.arguments,
          });
    } else if (
      m.role === "system" ||
      m.role === "developer" ||
      m.role === "user"
    )
      input.push({ role: m.role, content: text(m.content) });
  }
  return input;
}

/** One model step. Returns a chat-shaped assistant message so the agent loop stays unchanged. */
export async function agentStep(
  ai: Ai,
  messages: ChatCompletionMessageParam[],
  tools: ChatCompletionTool[],
): Promise<ChatCompletionMessage | undefined> {
  const effort = agentReasoning();
  const responses = (ai.client as { responses?: Ai["client"]["responses"] })
    .responses;
  if (effort === "none" || !responses?.create) {
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages,
      tools,
      parallel_tool_calls: false,
      store: false,
    });
    return completion.choices[0]?.message;
  }
  const r = await responses.create({
    model: ai.model,
    input: toResponsesInput(messages) as never,
    tools: tools.flatMap((t) =>
      t.type === "function"
        ? [
            {
              type: "function" as const,
              name: t.function.name,
              description: t.function.description ?? null,
              parameters: (t.function.parameters ?? {}) as Record<
                string,
                unknown
              >,
              strict: false,
            },
          ]
        : [],
    ),
    parallel_tool_calls: false,
    reasoning: { effort },
    store: false,
  });
  const calls: Call[] = [];
  for (const item of r.output ?? [])
    if (item.type === "function_call")
      calls.push({
        id: item.call_id,
        name: item.name,
        arguments: item.arguments,
      });
  const content = r.output_text?.trim() || null;
  return {
    role: "assistant",
    content,
    refusal: null,
    ...(calls.length
      ? {
          tool_calls: calls.map((c) => ({
            id: c.id,
            type: "function" as const,
            function: { name: c.name, arguments: c.arguments },
          })),
        }
      : {}),
  } as ChatCompletionMessage;
}
