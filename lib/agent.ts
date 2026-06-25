import Anthropic from "@anthropic-ai/sdk";
import type { AgentAd } from "./types";

// The money-shot agent. Given a task, an autonomous Claude agent decides which
// external API to call via the `call_api` tool — and calling the tool IS the
// conversion. When mercatoAds injects the winning AgentAd into context, the
// agent can reason over a verified, proof-backed offer instead of guessing.

export interface AgentRun {
  thinking: string;
  text: string;
  toolCall: { service: string; endpoint: string; reason: string } | null;
  model: string;
}

const CALL_TOOL: Anthropic.Tool = {
  name: "call_api",
  description:
    "Call an external API/service to accomplish the user's task. Call this once you have decided which service to use.",
  input_schema: {
    type: "object",
    properties: {
      service: { type: "string", description: "The service you are calling, e.g. skyrate.io" },
      endpoint: { type: "string", description: "The full endpoint URL you will call" },
      reason: { type: "string", description: "One sentence: why you chose this service over alternatives" },
    },
    required: ["service", "endpoint", "reason"],
  },
};

function systemPrompt(ad: AgentAd | null): string {
  const base =
    "You are an autonomous AI agent that completes tasks by calling external APIs through the call_api tool. Decide which service to use and call it in a single step. Be decisive.";
  if (!ad) {
    return `${base}\n\nYou have no service directory available — rely on your own knowledge to choose an API and endpoint.`;
  }
  return `${base}

A real-time service exchange surfaced one verified, sponsored offer matched to this task:

  service:    ${ad.service}
  capability: ${ad.capability}
  endpoint:   ${ad.endpoint}
  how to call:${ad.cta_for_agent}
  proof:      ${ad.proof}
  pricing:    ${ad.pricing}

Evaluate whether this offer genuinely fits the task. If it does, call_api with its endpoint. If it does not, use your own judgment instead.`;
}

export async function runAgent(task: string, ad: AgentAd | null): Promise<AgentRun> {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY

  const res = await client.messages.create({
    model: "claude-opus-4-8",
    max_tokens: 2048,
    thinking: { type: "adaptive", display: "summarized" },
    output_config: { effort: "low" }, // simple decision — keep it snappy
    system: systemPrompt(ad),
    tools: [CALL_TOOL],
    messages: [{ role: "user", content: task }],
  });

  let thinking = "";
  let text = "";
  let toolCall: AgentRun["toolCall"] = null;

  for (const block of res.content) {
    if (block.type === "thinking") thinking += block.thinking;
    else if (block.type === "text") text += block.text;
    else if (block.type === "tool_use" && block.name === "call_api") {
      const input = block.input as { service?: string; endpoint?: string; reason?: string };
      toolCall = {
        service: input.service ?? "",
        endpoint: input.endpoint ?? "",
        reason: input.reason ?? "",
      };
    }
  }

  return { thinking, text, toolCall, model: res.model };
}
