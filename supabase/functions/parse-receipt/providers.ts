// Vision providers for receipt reading.
//
// Everything about *what* we ask for (the prompt, the JSON shape, validation)
// lives in index.ts and schema.ts and is shared. A provider only knows how to
// send one image plus one prompt to its API and hand back the JSON object it
// replied with, so adding another (Gemini, a local model) is a small function,
// not a rewrite.

import Anthropic from "npm:@anthropic-ai/sdk@1.11.0";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk@1.11.0/helpers/zod";
import { ReceiptSchema } from "./schema.ts";

export type ProviderName = "anthropic" | "openai";

export interface VisionRequest {
  imageBase64: string;
  mediaType: string;
  prompt: string;
}

export interface VisionProvider {
  name: ProviderName;
  /** Model actually used, for logging and the receipt's record. */
  model: string;
  /** Returns the model's reply as a parsed JSON value; the caller validates it. */
  read(req: VisionRequest): Promise<unknown>;
}

class ProviderError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const DEFAULT_MODELS: Record<ProviderName, string> = {
  anthropic: "claude-haiku-5-5",
  openai: "gpt-4.1-mini",
};

/** The reply the user sees whenever the upstream API fails; its details go to the logs only. */
const UNAVAILABLE = "The receipt reader is unavailable right now";

/**
 * Picks the provider: the caller may ask for one (handy for comparing them on
 * the same receipt), otherwise RECEIPT_PROVIDER, otherwise whichever key is set.
 */
export function selectProvider(requested?: string): VisionProvider {
  const name = (requested || Deno.env.get("RECEIPT_PROVIDER") || autodetect()) as ProviderName;
  if (name === "openai") return openai();
  if (name === "anthropic") return anthropic();
  throw new ProviderError(400, `Unknown receipt provider "${name}"`);
}

function autodetect(): ProviderName {
  if (Deno.env.get("ANTHROPIC_API_KEY")) return "anthropic";
  if (Deno.env.get("OPENAI_API_KEY")) return "openai";
  throw new ProviderError(500, "No receipt-reading API key is set on this function");
}

function requireKey(name: string): string {
  const key = Deno.env.get(name);
  if (!key) throw new ProviderError(500, `${name} is not set on this function`);
  return key;
}

type ImageMediaType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";
const IMAGE_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/gif", "image/webp"];

function anthropic(): VisionProvider {
  const model = Deno.env.get("ANTHROPIC_MODEL") || DEFAULT_MODELS.anthropic;
  return {
    name: "anthropic",
    model,
    async read({ imageBase64, mediaType, prompt }) {
      if (!IMAGE_TYPES.includes(mediaType)) {
        throw new ProviderError(415, "Use a JPEG, PNG, GIF or WebP photo");
      }
      const client = new Anthropic({ apiKey: requireKey("ANTHROPIC_API_KEY") });

      let response;
      try {
        response = await client.messages.parse({
          model,
          // Thinking counts toward this cap, so leave room beyond the ~400-token JSON.
          max_tokens: 4096,
          output_config: {
            // Reading a receipt is extraction, not reasoning: low effort keeps it fast and cheap.
            effort: "low",
            // The API guarantees the reply matches ReceiptSchema.
            format: zodOutputFormat(ReceiptSchema),
          },
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: mediaType as ImageMediaType, data: imageBase64 } },
              { type: "text", text: prompt },
            ],
          }],
        });
      } catch (err) {
        if (err instanceof Anthropic.APIError) {
          console.error("anthropic error:", err.status, err.message.slice(0, 500));
          // A 401 there is our misconfiguration, not the caller's fault.
          throw new ProviderError(err.status === 401 ? 500 : 502, UNAVAILABLE);
        }
        throw err;
      }

      if (response.stop_reason === "refusal") {
        console.error("anthropic refusal:", response.stop_details?.category ?? "uncategorized");
        throw new ProviderError(422, "Could not read this image as a receipt");
      }
      if (response.stop_reason === "max_tokens") {
        console.error("anthropic reply hit max_tokens");
        throw new ProviderError(502, "That receipt was too long to read in one go");
      }
      if (!response.parsed_output) throw new ProviderError(502, "Could not read the receipt");
      return response.parsed_output;
    },
  };
}

function openai(): VisionProvider {
  const model = Deno.env.get("OPENAI_MODEL") || DEFAULT_MODELS.openai;
  return {
    name: "openai",
    model,
    async read({ imageBase64, mediaType, prompt }) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${requireKey("OPENAI_API_KEY")}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          // Ask for JSON explicitly; the prompt describes the shape.
          response_format: { type: "json_object" },
          messages: [{
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: `data:${mediaType};base64,${imageBase64}` } },
            ],
          }],
        }),
      });
      if (!res.ok) {
        console.error("openai error:", res.status, (await res.text()).slice(0, 500));
        throw new ProviderError(res.status === 401 ? 500 : 502, UNAVAILABLE);
      }
      const body = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
      const text = body.choices?.[0]?.message?.content ?? "";
      try {
        return JSON.parse(text);
      } catch {
        throw new ProviderError(502, "Could not read the receipt");
      }
    },
  };
}

export { ProviderError };
