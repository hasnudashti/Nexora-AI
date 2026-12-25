
export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" }
      });

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // EXISTING AI CHAT
      if (path === "/api/chat") {
        if (request.method !== "POST") {
          return json({ error: "POST request required." }, 405);
        }

        if (!env.GROQ_API_KEY) {
          return json({ error: "GROQ_API_KEY Secret missing." }, 500);
        }

        const body = await request.json();
        const message = String(body.message || "").trim();
        const mode = String(body.mode || "chat");

        if (!message) {
          return json({ error: "Message is empty." }, 400);
        }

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
      }

      // MAGIC HOUR ACCOUNT / CREDIT CHECK
      if (path === "/api/video/account") {
        if (request.method !== "GET") {
          return json({ error: "GET request required." }, 405);
        }

        if (!env.MAGIC_HOUR_API_KEY) {
          return json({ error: "MAGIC_HOUR_API_KEY Secret missing." }, 500);
        }

        const response = await fetch(
          "https://api.magichour.ai/v1/account",
          {
            headers: {
              "Authorization": `Bearer ${env.MAGIC_HOUR_API_KEY}`,
              "Accept": "application/json"
            }
          }
        );

        const data = await response.json();
        return json(data, response.status);
      }

      // GENERATE ONE AI VIDEO CLIP
      if (path === "/api/video/generate") {
        if (request.method !== "POST") {
          return json({ error: "POST request required." }, 405);
        }

        if (!env.MAGIC_HOUR_API_KEY) {
          return json({ error: "MAGIC_HOUR_API_KEY Secret missing." }, 500);
        }

        const body = await request.json();
        const prompt = String(body.prompt || "").trim();
        const style = String(body.style || "realistic").trim();
        const duration = Number(body.duration || 5);
        const aspectRatio = String(body.aspectRatio || "16:9");

        if (!prompt) {
          return json({ error: "Video prompt is required." }, 400);
        }

        if (prompt.length > 3000) {
          return json({ error: "Prompt is too long." }, 413);
        }

        // Start with short test clips. Free accounts have a 10-second limit.
        if (!Number.isFinite(duration) || duration < 1 || duration > 10) {
          return json({
            error: "Test clip duration must be between 1 and 10 seconds."
          }, 400);
        }

        if (!["16:9", "9:16", "1:1"].includes(aspectRatio)) {
          return json({ error: "Invalid aspect ratio." }, 400);
        }

        const styleInstructions = {
          realistic: "Photorealistic cinematic live-action scene.",
          cartoon: "High quality animated cartoon style.",
          documentary: "Realistic documentary cinematography and natural lighting.",
          anime: "Detailed anime animation style."
        };

        const finalPrompt =
          `${styleInstructions[style] || "Creative cinematic visual style."} ${prompt}`;

        const response = await fetch(
          "https://api.magichour.ai/v1/text-to-video",
          {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.MAGIC_HOUR_API_KEY}`,
              "Content-Type": "application/json",
              "Accept": "application/json",
              "Idempotency-Key": crypto.randomUUID()
            },
            body: JSON.stringify({
              end_seconds: duration,
              aspect_ratio: aspectRatio,
              model: "ltx-2.5",
              resolution: "480p",
              audio: false,
              name: "Nexora AI Video Clip",
              style: {
                prompt: finalPrompt
              }
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          return json({
            error: data.message || data.error || "Video generation failed.",
            details: data
          }, response.status);
        }

        return json({
          success: true,
          message: "Video generation job submitted.",
          projectId: data.id,
          creditsCharged: data.credits_charged
        });
      }

      // CHECK VIDEO STATUS AND DOWNLOAD URL
      if (path === "/api/video/status") {
        if (request.method !== "GET") {
          return json({ error: "GET request required." }, 405);
        }

        if (!env.MAGIC_HOUR_API_KEY) {
          return json({ error: "MAGIC_HOUR_API_KEY Secret missing." }, 500);
        }

        const projectId = url.searchParams.get("id");

        if (!projectId || !/^[a-zA-Z0-9_-]+$/.test(projectId)) {
          return json({ error: "Valid project ID is required." }, 400);
        }

        const response = await fetch(
          `https://api.magichour.ai/v1/video-projects/${encodeURIComponent(projectId)}`,
          {
            headers: {
              "Authorization": `Bearer ${env.MAGIC_HOUR_API_KEY}`,
              "Accept": "application/json"
            }
          }
        );

        const data = await response.json();

        if (!response.ok) {
          return json({
            error: data.message || "Could not check video status.",
            details: data
          }, response.status);
        }

        return json({
          success: true,
          projectId: data.id,
          status: data.status,
          error: data.error || null,
          downloads: data.downloads || [],
          creditsCharged: data.credits_charged
        });
      }

      return json({
        name: "Nexora AI",
        status: "running",
        message: "Nexora AI backend is online."
      });

    } catch (error) {
      return json({
        error: error.message || "Server error."
      }, 500);
    }
  }
};
