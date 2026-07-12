import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./promptBuilder";

const PROVIDER = (process.env.AI_PROVIDER || "anthropic").toLowerCase();

let anthropic: Anthropic | null = null;
function getAnthropic(): Anthropic {
  if (!anthropic) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY is not set");
    }
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return anthropic;
}

/** Strips ```json fences etc, in case the model wraps its output. */
function cleanJson(text: string): string {
  return text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

/**
 * Sends a single prompt to the configured LLM provider and returns raw
 * text output. Provider-specific wiring lives here so the extraction
 * logic (batching, validation, retries) stays provider-agnostic.
 */
export async function callAi(userPrompt: string): Promise<string> {
  switch (PROVIDER) {
    case "anthropic":
      return callAnthropic(userPrompt);
    case "openai":
      return callOpenAi(userPrompt);
    case "gemini":
      return callGemini(userPrompt);
    default:
      throw new Error(`Unsupported AI_PROVIDER: ${PROVIDER}`);
  }
}

async function callAnthropic(userPrompt: string): Promise<string> {
  const client = getAnthropic();
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5";

  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Anthropic response contained no text block");
  }
  return cleanJson(textBlock.text);
}

async function callOpenAi(userPrompt: string): Promise<string> {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI error: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as any;
  return cleanJson(data.choices[0].message.content as string);
}

async function callGemini(userPrompt: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini error: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as any;
  return cleanJson(data.candidates[0].content.parts[0].text as string);
}
