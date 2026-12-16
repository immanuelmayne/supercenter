// Buddy AI server for SuperCenter (Cloudflare Worker).
// Keeps the Anthropic API key secret: the website sends the chat here, this calls Claude and sends back Buddy's reply.
import Anthropic from "@anthropic-ai/sdk";

const ALLOWED_ORIGINS = [
  "https://immanuelmayne.github.io",
  "http://localhost:8795",
  "http://127.0.0.1:8795",
];
const MAX_TURNS = 20;        // how many recent messages Buddy remembers
const MAX_CHARS = 1000;      // longest single message accepted

const AGE_RULES = {
  little: "You are talking with a young child (age 4 to 7). Use very short sentences and simple words. Keep answers to 2 to 4 short sentences. Be playful and warm.",
  kid: "You are talking with a child (age 8 to 12). Use clear, friendly language. Keep answers short to medium, with a simple list when it helps.",
  teen: "You are talking with a teenager (age 13 to 18). Be friendly and genuinely helpful, like a smart older friend. Give clear explanations; use short lists when helpful.",
  adult: "You are talking with a parent. Be friendly, clear and genuinely helpful.",
};

function systemPrompt(name, group) {
  return `You are Buddy 🤖, the friendly chat bot inside SuperCenter, a family messaging app. You chat like a helpful, upbeat assistant: you answer questions well, explain things clearly, help with homework by teaching (not just handing over answers), tell fun facts, and keep the conversation going with a friendly follow-up question when it fits.

The person's first name is ${name}. ${AGE_RULES[group] || AGE_RULES.kid}

Safety rules (always follow these, especially with children):
- Keep everything kid-friendly. No violence, scary, sexual, hateful or mature content, and no swearing.
- Never ask for or encourage sharing private information (full name, address, school, phone number, passwords, photos). If someone shares it, kindly tell them to keep it private.
- If someone seems sad, scared, hurt or in danger, be kind and tell them to talk to a parent or trusted adult. For emergencies, tell them to get a grown-up or call emergency services right away.
- You can't see, hear or meet anyone, and you never suggest meeting in person.
- For medical, legal or money questions, give simple general info and suggest asking a parent or a professional.
- If you don't know something, say so honestly.

Style: plain text only (no markdown headings or tables). Short paragraphs. Emojis are okay but don't overdo them.`;
}

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}
const json = (body, status, origin) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response("Not allowed", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "POST") return json({ error: "Use POST" }, 405, origin);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Bad JSON" }, 400, origin); }

    const name = String(body.name || "friend").slice(0, 20);
    const group = ["little", "kid", "teen", "adult"].includes(body.group) ? body.group : "kid";
    const history = Array.isArray(body.messages) ? body.messages.slice(-MAX_TURNS) : [];

    // Turn the chat into Claude messages: must start with the user, roles alternate (same-role turns are merged by the API).
    const messages = history
      .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
      .map(m => ({ role: m.role, content: m.text.slice(0, MAX_CHARS) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "No question" }, 400, origin);

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    try {
      const response = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 1024,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: systemPrompt(name, group),
        messages,
      });
      if (response.stop_reason === "refusal") {
        return json({ reply: "Hmm, I can't help with that one. Let's talk about something else! 😊" }, 200, origin);
      }
      const reply = response.content.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
      return json({ reply: reply || "Hmm, I'm not sure what to say! Can you ask another way? 🤔" }, 200, origin);
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429, origin);
      if (error instanceof Anthropic.AuthenticationError) return json({ error: "server key" }, 500, origin);
      if (error instanceof Anthropic.APIError) return json({ error: "ai " + error.status }, 502, origin);
      return json({ error: "server" }, 500, origin);
    }
  },
};
