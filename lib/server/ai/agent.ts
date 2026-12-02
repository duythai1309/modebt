import { AGENT_PERSONA, plainText, verifiedWording } from "./persona";
import { chipReply, guardReply, safetyReply, withTone } from "./moni-tone";
import { loadSkill, skillTools } from "./skills";
import { mockSkill, round14Intent } from "@/lib/core/skills";
import type { PromptSkillName } from "@/lib/contracts";
import { digitizeVi } from "@/lib/core/voice-text";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { AgentRequest, AgentResponse } from "@/lib/contracts";
import { agentIntent, agentReply } from "@/lib/core/agent-mock";
import { MAX_ACTIONS, resolveTurn } from "@/lib/core/agent-context";
import { getAi, type Ai, logAiFallback } from "./client";
import {
  agentTools,
  executeAgentTool,
  isAgentTool,
  loadAgentLedger,
  writeNames,
} from "./agent-tools";
import type { ShopContext } from "../store";
import { HttpError } from "../http";

// "Quán cơm Bình Dân trả vài 10.000" → "Phần “Quán cơm Bình Dân trả …” mình chưa ghi: bạn cho biết số tiền…"
function leftover(commands: string[], parts: AgentResponse[]): string {
  const i = parts.findIndex((p) => !p.actions.length);
  const label = commands[i].split(/\s+(?:vài\s+)?\d/u)[0].trim();
  const reply = parts[i].reply;
  return label && label !== commands[i]
    ? "Phần “" + label + " …” mình chưa ghi: " + reply.charAt(0).toLowerCase() + reply.slice(1)
    : reply;
}
export async function runAgent(
  req: AgentRequest,
  ctx: ShopContext,
  ai: Ai | null = getAi(),
): Promise<AgentResponse> {
  const text = req.messages.at(-1)?.text ?? "";
  const safe =
    req.messages.at(-1)?.role === "user"
      ? (safetyReply(text) ?? guardReply(text) ?? chipReply(text))
      : null;
  if (safe) return Object.assign(safe, { modelCalls: 0 });
  const r = await answerAgent(req, ctx, ai);
  const out = withTone(r, text);
  out.reply = plainText(out.reply); // last line of defence for every model-worded path
  return Object.assign(out, {
    modelCalls: (r as { modelCalls?: number }).modelCalls,
  });
}

async function answerAgent(
  req: AgentRequest,
  ctx: ShopContext,
  ai: Ai | null,
): Promise<AgentResponse> {
  // Voice transcripts spell numbers out; digitize once so the model, tools and parsers agree.
  req = {
    ...req,
    messages: req.messages.map((m, i) =>
      i === req.messages.length - 1 && m.role === "user"
        ? { ...m, text: digitizeVi(m.text) }
        : m,
    ),
  };
  if (req.messages.at(-1)?.role !== "user")
    throw new HttpError(400, "Vui lòng gửi câu hỏi của bạn.");
  let modelCalls = 0;
  const ledger = await loadAgentLedger(ctx, new Date());
  // Round 12: resolve pronouns, corrections, slot answers and compound commands from the
  // conversation into self-contained commands, using only the person's words and ledger names.
  const turn = resolveTurn(req.messages, ledger.parties);
  if (turn.type === "cancel" || turn.type === "ask")
    return Object.assign(agentReply(turn.reply), { modelCalls });
  if (turn.type === "split") {
    const parts = await Promise.all(
      turn.commands.map((text) => {
        const tool = agentIntent(text);
        const one: AgentRequest = {
          ...req,
          messages: [{ role: "user", text }],
        };
        return tool
          ? executeAgentTool(tool, {}, one, ctx, ledger)
          : Promise.resolve(agentReply("Bạn nói rõ thao tác giúp mình nhé."));
      }),
    );
    const merged = agentReply(parts[0].reply);
    merged.actions = parts.flatMap((p) => p.actions).slice(0, MAX_ACTIONS);
    merged.cards = parts.flatMap((p) => p.cards);
    merged.toolsUsed = [...new Set(parts.flatMap((p) => p.toolsUsed))];
    if (merged.actions.length)
      merged.reply =
        "Bạn kiểm tra " +
        merged.actions.length +
        " thao tác rồi xác nhận nhé." +
        (merged.actions.length < turn.commands.length
          ? " " + leftover(turn.commands, parts)
          : "");
    return Object.assign(merged, { modelCalls });
  }
  if (turn.changed)
    req = {
      ...req,
      messages: [
        ...req.messages.slice(0, -1),
        { role: "user", text: turn.text },
      ],
    };
  const last = req.messages.at(-1)!;
  const intent = agentIntent(last.text);
  const r14 = round14Intent(last.text);
  const fallback = () =>
    mockSkill(last.text, ledger) ??
    (intent
      ? executeAgentTool(intent, {}, req, ctx, ledger)
      : agentReply("Bạn muốn tra sổ hay ghi giao dịch?"));
  if (!ai || (ledger.viewer && intent && writeNames.has(intent)))
    return Object.assign(await fallback(), { modelCalls });
  // Round 15 voice fast path: a spoken write that the deterministic parser already turns into
  // ONE complete entry (existing party resolved, amount, kind) needs no model call.
  if (req.source === "voice" && !r14 && intent === "record_entry") {
    const quick = await executeAgentTool(intent, {}, req, ctx, ledger);
    if (completeVoiceEntry(quick))
      return Object.assign({ ...quick, usedAi: false }, { modelCalls });
  }
  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: AGENT_PERSONA,
    },
    ...req.messages.map((m) => ({ role: m.role, content: m.text })),
  ];
  let answer: AgentResponse | undefined;
  const seen = new Set<string>();
  let loaded: PromptSkillName | undefined;
  const outputs: unknown[] = [];
  try {
    for (let step = 0; step < (loaded ? 6 : 4); step++) {
      modelCalls++;
      const completion = await ai.client.chat.completions.create({
        model: ai.model,
        messages,
        tools: agentTools(ledger.viewer).filter(
          (t) => !loaded || skillTools(loaded).includes(t.function.name),
        ),
        parallel_tool_calls: false,
        // gpt-6-luna rejects function tools on chat.completions unless reasoning is off (HTTP 400),
        // which silently dropped every agent turn to the rule-based fallback.
        reasoning_effort: "none",
        store: false,
      });
      const message = completion.choices[0]?.message;
      const call = message?.tool_calls?.[0];
      if (message?.content && !message.tool_calls?.length && loaded && answer) {
        const text = verifiedWording(message.content, outputs);
        // Only verified tool facts may reach a final skill explanation.
        if (text) answer.reply = text;
      }
      if (
        !message ||
        !call ||
        call.type !== "function" ||
        !isAgentTool(call.function.name)
      )
        break;
      if (loaded && !skillTools(loaded).includes(call.function.name)) break;
      if (call.function.name === "load_skill") {
        if (loaded) break;
        const parsed = JSON.parse(call.function.arguments);
        if (
          !["reconcile_party", "business_advice", "ledger_cleanup"].includes(
            parsed.name,
          )
        )
          break;
        loaded = parsed.name as PromptSkillName;
      }
      const key = call.function.name + call.function.arguments;
      if (seen.has(key)) break;
      seen.add(key);
      const response = await executeAgentTool(
        call.function.name,
        JSON.parse(call.function.arguments),
        req,
        ctx,
        ledger,
      );
      if (loaded && call.function.name === "propose_plan")
        for (const card of response.cards)
          if (card.type === "plan") card.plan.skill = loaded;
      outputs.push(response);
      if (!answer) answer = { ...response, usedAi: true };
      else {
        answer.reply = response.reply;
        answer.cards.push(...response.cards);
        answer.actions.push(
          ...response.actions.filter(
            (a) =>
              !answer!.actions.some(
                (prev) =>
                  prev.kind === a.kind &&
                  JSON.stringify(prev.lines) === JSON.stringify(a.lines),
              ),
          ),
        );
        answer.toolsUsed = [
          ...new Set([...answer.toolsUsed, ...response.toolsUsed]),
        ];
      }
      // The client renders amounts and actions from the executor, never free-form model output.
      messages.push(message, {
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify({
          ...(call.function.name === "load_skill" && loaded
            ? { instructions: loadSkill(loaded) }
            : {}),
          reply: response.reply,
          proposals: response.actions.map((a) => a.title),
          cards: response.cards.map((c) =>
            c.type === "party"
              ? { type: c.type, name: c.party.name, balance: c.party.balance }
              : c,
          ),
        }),
      });
      if (
        call.function.name === "run_skill" ||
        call.function.name === "propose_plan" ||
        answer.actions.length >= MAX_ACTIONS
      )
        break;
    }
  } catch (error) {
    logAiFallback("agent", error);
    /* Keep completed tools, otherwise use the deterministic interpreter. */
  }
  if (!r14 && intent && writeNames.has(intent) && !answer?.actions.length)
    return Object.assign(await fallback(), { modelCalls });
  if (answer) {
    answer.actions = answer.actions.slice(0, MAX_ACTIONS);
    return Object.assign(answer, { modelCalls });
  }
  return Object.assign(await fallback(), { modelCalls });
}

/** One entry proposal with every slot filled: party already in the ledger (no candidates to
 * choose from, nothing to create), positive amount and an entry kind. */
export function completeVoiceEntry(r: AgentResponse) {
  if (r.actions.length !== 1) return false;
  const [a] = r.actions;
  return (
    a.kind === "entry" &&
    !!a.entry?.partyId &&
    !a.party &&
    a.candidates.length === 0 &&
    Number.isSafeInteger(a.entry.amount) &&
    a.entry.amount > 0 &&
    !!a.entry.kind
  );
}
