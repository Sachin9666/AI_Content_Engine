import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

loadEnvFile();

const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const MURF_API_KEY = process.env.MURF_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MURF_VOICE_ID = process.env.MURF_VOICE_ID || "en-US-natalie";
const MURF_LOCALE = process.env.MURF_LOCALE || "en-US";
const MURF_TEXT_LIMIT = 3000;

const OPTION_LABELS = {
  Podcast: "Podcast",
  "Twitter tweet": "Twitter Thread",
  "linkedin post": "LinkedIn Post",
  summary: "Summary",
};

const server = createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      geminiConfigured: Boolean(GEMINI_API_KEY),
      murfConfigured: Boolean(MURF_API_KEY),
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/generate") {
    try {
      const body = await readJsonBody(req);
      const topic = String(body.topic || "").trim();
      const tone = String(body.tone || "Professional").trim();
      const selectedOptions = Array.isArray(body.selectedOptions)
        ? body.selectedOptions.map((item) => String(item).trim()).filter(Boolean)
        : [];

      if (!topic) {
        sendJson(res, 400, { error: "Topic is required." });
        return;
      }

      if (selectedOptions.length === 0) {
        sendJson(res, 400, { error: "At least one content option is required." });
        return;
      }

      if (!GEMINI_API_KEY) {
        sendJson(res, 503, {
          error: "Missing GEMINI_API_KEY. Add it to your environment before generating content.",
        });
        return;
      }

      const generated = await generateWithGemini({
        topic,
        tone,
        selectedOptions,
      });

      let audioFile = "";

      if (selectedOptions.includes("Podcast")) {
        if (!MURF_API_KEY) {
          sendJson(res, 503, {
            error:
              "Missing MURF_API_KEY. Add it to your environment to generate podcast audio.",
          });
          return;
        }

        if (!generated.podcast_script) {
          sendJson(res, 502, {
            error: "Gemini did not return a podcast script for audio generation.",
          });
          return;
        }

        const podcastScript = ensureMurfSafeText(generated.podcast_script);
        const murfResponse = await generateSpeechWithMurf(podcastScript);
        audioFile = murfResponse.audioFile || "";
      }

      sendJson(res, 200, {
        audioFile,
        twitter_thread: generated.twitter_thread || "",
        linkedin_post: generated.linkedin_post || "",
        summary: generated.summary || "",
      });
    } catch (error) {
      console.error(error);
      sendJson(res, 500, {
        error:
          error instanceof Error ? error.message : "Internal server error.",
      });
    }
    return;
  }

  sendJson(res, 404, { error: "Route not found." });
});

server.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});

async function generateWithGemini({ topic, tone, selectedOptions }) {
  const requestedKeys = optionValuesToResponseKeys(selectedOptions);
  const initialText = await requestGeminiText(
    buildTaggedPrompt({ topic, tone, requestedKeys })
  );
  const parsed = coerceGeneratedFields(
    parseTaggedSections(initialText),
    selectedOptions
  );

  const missingKeys = requestedKeys.filter((key) => !parsed[key]);

  if (missingKeys.length > 0) {
    const retryText = await requestGeminiText(
      buildMissingSectionsPrompt({
        topic,
        tone,
        existing: parsed,
        missingKeys,
      })
    );

    const retryParsed = parseTaggedSections(retryText);

    for (const key of missingKeys) {
      if (retryParsed[key]) {
        parsed[key] = retryParsed[key];
      }
    }
  }

  return {
    podcast_script: parsed.podcast_script || "",
    twitter_thread: parsed.twitter_thread || "",
    linkedin_post: parsed.linkedin_post || "",
    summary: parsed.summary || "",
  };
}

function buildTaggedPrompt({ topic, tone, requestedKeys }) {
  return [
    "You are an AI content generator.",
    `Topic: ${topic}`,
    `Tone: ${tone}`,
    `Requested outputs: ${requestedKeys.join(", ")}`,
    "",
    "Return plain text only using the exact section markers below.",
    "Do not return JSON.",
    "Do not wrap the output in markdown fences.",
    "Do not combine multiple outputs into one section.",
    "Only include sections that were requested.",
    "",
    "Section format:",
    "[START_podcast_script]",
    "content here",
    "[END_podcast_script]",
    "[START_twitter_thread]",
    "content here",
    "[END_twitter_thread]",
    "[START_linkedin_post]",
    "content here",
    "[END_linkedin_post]",
    "[START_summary]",
    "content here",
    "[END_summary]",
    "",
    `Requested sections only: ${requestedKeys.join(", ")}`,
  ].join("\n");
}

function buildMissingSectionsPrompt({ topic, tone, existing, missingKeys }) {
  return [
    "A previous generation missed some required sections.",
    `Topic: ${topic}`,
    `Tone: ${tone}`,
    `Missing sections: ${missingKeys.join(", ")}`,
    "",
    "Return only the missing sections using the exact markers below.",
    "Do not include any section that is not missing.",
    "Do not include explanations.",
    "Do not return JSON.",
    "",
    "Already generated content for context:",
    existing.twitter_thread
      ? `[twitter_thread]\n${existing.twitter_thread}`
      : "",
    existing.linkedin_post
      ? `[linkedin_post]\n${existing.linkedin_post}`
      : "",
    existing.summary ? `[summary]\n${existing.summary}` : "",
    existing.podcast_script
      ? `[podcast_script]\n${existing.podcast_script}`
      : "",
    "",
    "Use these exact markers:",
    "[START_podcast_script]...[END_podcast_script]",
    "[START_twitter_thread]...[END_twitter_thread]",
    "[START_linkedin_post]...[END_linkedin_post]",
    "[START_summary]...[END_summary]",
  ]
    .filter(Boolean)
    .join("\n");
}

async function requestGeminiText(prompt) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
      }),
    }
  );

  const text = await response.text();

  if (!response.ok) {
    throw new Error(`Gemini request failed: ${text}`);
  }

  const payload = JSON.parse(text);
  const modelText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!modelText) {
    throw new Error("Gemini response did not include generated content.");
  }

  return modelText;
}

function optionValuesToResponseKeys(selectedOptions) {
  const keys = [];

  if (selectedOptions.includes("Podcast")) {
    keys.push("podcast_script");
  }
  if (selectedOptions.includes("Twitter tweet")) {
    keys.push("twitter_thread");
  }
  if (selectedOptions.includes("linkedin post")) {
    keys.push("linkedin_post");
  }
  if (selectedOptions.includes("summary")) {
    keys.push("summary");
  }

  return keys;
}

function coerceGeneratedFields(parsed, selectedOptions) {
  const result = {
    podcast_script: typeof parsed?.podcast_script === "string" ? parsed.podcast_script.trim() : "",
    twitter_thread: typeof parsed?.twitter_thread === "string" ? parsed.twitter_thread.trim() : "",
    linkedin_post: typeof parsed?.linkedin_post === "string" ? parsed.linkedin_post.trim() : "",
    summary: typeof parsed?.summary === "string" ? parsed.summary.trim() : "",
  };

  const populatedKeys = Object.entries(result)
    .filter(([, value]) => value)
    .map(([key]) => key);

  if (populatedKeys.length === 1) {
    const onlyKey = populatedKeys[0];
    const split = splitCombinedContent(result[onlyKey]);

    if (split.podcast_script) {
      result.podcast_script = split.podcast_script;
    }
    if (split.twitter_thread) {
      result.twitter_thread = split.twitter_thread;
    }
    if (split.linkedin_post) {
      result.linkedin_post = split.linkedin_post;
    }
    if (split.summary) {
      result.summary = split.summary;
    }
  }

  const allowedKeys = new Set(optionValuesToResponseKeys(selectedOptions));

  for (const key of Object.keys(result)) {
    if (!allowedKeys.has(key)) {
      result[key] = "";
    }
  }

  return result;
}

function splitCombinedContent(text) {
  const normalized = String(text || "").replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n");
  const sections = {};
  let currentKey = "";

  const headingMap = [
    { pattern: /^podcast\s*:?\s*$/i, key: "podcast_script" },
    { pattern: /^twitter(?:\s*thread)?\s*:?\s*$/i, key: "twitter_thread" },
    { pattern: /^linkedin\s*:?\s*$/i, key: "linkedin_post" },
    { pattern: /^linkedin post\s*:?\s*$/i, key: "linkedin_post" },
    { pattern: /^summary\s*:?\s*$/i, key: "summary" },
  ];

  for (const line of lines) {
    const trimmed = line.trim();
    const matched = headingMap.find((item) => item.pattern.test(trimmed));

    if (matched) {
      currentKey = matched.key;
      if (!sections[currentKey]) {
        sections[currentKey] = [];
      }
      continue;
    }

    if (currentKey) {
      sections[currentKey].push(line);
    }
  }

  return {
    podcast_script: (sections.podcast_script || []).join("\n").trim(),
    twitter_thread: (sections.twitter_thread || []).join("\n").trim(),
    linkedin_post: (sections.linkedin_post || []).join("\n").trim(),
    summary: (sections.summary || []).join("\n").trim(),
  };
}

function parseTaggedSections(rawText) {
  const text = String(rawText || "");

  return {
    podcast_script: extractTaggedSection(text, "podcast_script"),
    twitter_thread: extractTaggedSection(text, "twitter_thread"),
    linkedin_post: extractTaggedSection(text, "linkedin_post"),
    summary: extractTaggedSection(text, "summary"),
  };
}

function extractTaggedSection(text, key) {
  const pattern = new RegExp(
    `\\[START_${key}\\]([\\s\\S]*?)\\[END_${key}\\]`,
    "i"
  );
  const match = text.match(pattern);
  return match ? match[1].trim() : "";
}

function ensureMurfSafeText(text) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();

  if (normalized.length <= MURF_TEXT_LIMIT) {
    return normalized;
  }

  const clipped = normalized.slice(0, MURF_TEXT_LIMIT - 3);
  const lastSentence = Math.max(
    clipped.lastIndexOf(". "),
    clipped.lastIndexOf("! "),
    clipped.lastIndexOf("? ")
  );

  if (lastSentence > 1200) {
    return clipped.slice(0, lastSentence + 1).trim();
  }

  const lastSpace = clipped.lastIndexOf(" ");
  if (lastSpace > 0) {
    return `${clipped.slice(0, lastSpace).trim()}...`;
  }

  return `${clipped.trim()}...`;
}

async function generateSpeechWithMurf(text) {
  const response = await fetch("https://api.murf.ai/v1/speech/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": MURF_API_KEY,
    },
    body: JSON.stringify({
      text,
      voiceId: MURF_VOICE_ID,
      locale: MURF_LOCALE,
      format: "MP3",
      modelVersion: "GEN2",
    }),
  });

  const payloadText = await response.text();

  if (!response.ok) {
    throw new Error(`Murf request failed: ${payloadText}`);
  }

  return JSON.parse(payloadText);
}

async function readJsonBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8");

  if (!raw) {
    return {};
  }

  return JSON.parse(raw);
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function loadEnvFile() {
  const envPath = resolve(process.cwd(), ".env");

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, "utf8");

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}
