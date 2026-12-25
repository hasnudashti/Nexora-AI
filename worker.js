
export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" }
      });

    if (new URL(request.url).pathname !== "/api/chat") {
      return json({ error: "Nexora AI is running." });
    }

    if (request.method !== "POST") {
      return json({ error: "POST request required." }, 405);
    }

    try {
      if (!env.GROQ_API_KEY) {
        return json({ error: "GROQ_API_KEY Secret missing." }, 500);
      }

      const body = await request.json();
      const message = String(body.message || "").trim();
      const mode = String(body.mode || "chat");

      if (!message) return json({ error: "Message is empty." }, 400);
      if (message.length > 20000) {
        return json({ error: "Message is too long." }, 413);
      }

      const systemPrompt = mode === "writing"
        ? "You are Nexora AI Writing Assistant. Write clear, useful and polished content."
        : "You are Nexora AI, a helpful multilingual AI assistant. Reply in the user's language.";

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.GROQ_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: message }
            ],
            temperature: 0.7,
            max_tokens: 2048
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return json({
          error: data.error?.message || "Groq connection failed."
        }, response.status);
      }

      return json({
        reply: data.choices?.[0]?.message?.content || "No answer received."
      });

    } catch (error) {
      return json({ error: error.message || "Server error." }, 500);
    }
  }
};
