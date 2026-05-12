const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, "public");
const dataPath = path.join(__dirname, "data", "university.json");
const universityData = JSON.parse(fs.readFileSync(dataPath, "utf8"));

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "GET" && requestUrl.pathname === "/api/health") {
    return sendJson(res, 200, {
      ok: true,
      university: universityData.universityName,
      aiEnabled: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
      provider: getAiProvider()
    });
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/university") {
    return sendJson(res, 200, {
      universityName: universityData.universityName,
      welcomeMessage: universityData.welcomeMessage,
      contacts: universityData.contacts
    });
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/chat") {
    return handleChat(req, res);
  }

  if (req.method === "GET") {
    return serveStaticFile(requestUrl.pathname, res);
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`University chatbot running at http://localhost:${PORT}`);
});

async function handleChat(req, res) {
  try {
    const body = await readJsonBody(req);
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message) {
      return sendJson(res, 400, { error: "Message is required." });
    }

    const matchedTopic = findRelevantTopic(message);
    const groundedContext = matchedTopic
      ? `Relevant university info: ${matchedTopic.answer}`
      : "No exact knowledge-base match was found. Offer general guidance and encourage contacting student services for official confirmation.";

    const provider = getAiProvider();

    if (provider) {
      const reply = await generateAiReply(message, groundedContext, provider);
      return sendJson(res, 200, {
        reply,
        provider,
        source: matchedTopic ? `knowledge-base:${matchedTopic.topic}` : "ai-general"
      });
    }

    const fallbackReply = buildFallbackReply(message, matchedTopic);
    return sendJson(res, 200, {
      reply: fallbackReply,
      source: matchedTopic ? `knowledge-base:${matchedTopic.topic}` : "fallback"
    });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, {
      error: "Something went wrong while processing the chat request."
    });
  }
}

function findRelevantTopic(message) {
  const normalized = message.toLowerCase();
  let bestMatch = null;
  let bestScore = 0;
  let bestSpecificity = 0;
  const feeIntent = /(fee|fees|tuition|cost|price|how much)/.test(normalized);
  const programmeIntent = /(programme|program|course|degree|study|offer|available)/.test(normalized);

  for (const entry of universityData.knowledgeBase) {
    let specificity = 0;
    const score = entry.keywords.reduce((total, keyword) => {
      if (normalized.includes(keyword)) {
        specificity = Math.max(specificity, keyword.length);
        return total + 1;
      }

      return total;
    }, 0);

    let adjustedScore = score;

    if (feeIntent && /(fee|fees|tuition|cost|price)/.test(entry.topic)) {
      adjustedScore += 2;
    }

    if (programmeIntent && /(programme|programmes|courses|computing|undergraduate|postgraduate)/.test(entry.topic)) {
      adjustedScore += 1;
    }

    if (
      adjustedScore > bestScore ||
      (adjustedScore === bestScore && specificity > bestSpecificity)
    ) {
      bestScore = adjustedScore;
      bestSpecificity = specificity;
      bestMatch = entry;
    }
  }

  return bestScore > 0 ? bestMatch : null;
}

function buildFallbackReply(message, matchedTopic) {
  if (matchedTopic) {
    return `${matchedTopic.answer} If you'd like, you can ask a follow-up about ${matchedTopic.topic}, deadlines, or contact information.`;
  }

  return [
    "I can help with common university questions about admissions, tuition, office hours, housing, courses, and international student support.",
    "I couldn't find an exact answer for that yet, so you may want to contact Student Services at",
    universityData.contacts.supportEmail + "."
  ].join(" ");
}

async function generateAiReply(message, groundedContext, provider) {
  if (provider === "gemini") {
    return generateGeminiReply(message, groundedContext);
  }

  return generateOpenAiReply(message, groundedContext);
}

async function generateGeminiReply(message, groundedContext) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: "You are a helpful university chatbot. Answer clearly, avoid inventing university policies, and stay grounded in provided context."
          }
        ]
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${groundedContext}\n\nStudent question: ${message}`
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();
  return extractGeminiText(result) || "I wasn't able to generate a response just now.";
}

async function generateOpenAiReply(message, groundedContext) {
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text:
                "You are a helpful university chatbot. Answer clearly, avoid inventing university policies, and stay grounded in provided context."
            }
          ]
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `${groundedContext}\n\nStudent question: ${message}`
            }
          ]
        }
      ],
      text: {
        format: {
          type: "text"
        }
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();
  return extractOutputText(result) || "I wasn't able to generate a response just now.";
}

function extractGeminiText(result) {
  const parts = result?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return "";
  }

  return parts
    .map((part) => (typeof part.text === "string" ? part.text.trim() : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
}

function extractOutputText(result) {
  if (typeof result.output_text === "string" && result.output_text.trim()) {
    return result.output_text.trim();
  }

  if (!Array.isArray(result.output)) {
    return "";
  }

  for (const item of result.output) {
    if (!Array.isArray(item.content)) {
      continue;
    }

    for (const contentItem of item.content) {
      if (contentItem.type === "output_text" && typeof contentItem.text === "string") {
        return contentItem.text.trim();
      }
    }
  }

  return "";
}

function serveStaticFile(requestPath, res) {
  const safePath = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = path.normalize(path.join(publicDir, safePath));

  if (!filePath.startsWith(publicDir)) {
    return sendJson(res, 403, { error: "Forbidden" });
  }

  fs.readFile(filePath, (error, fileBuffer) => {
    if (error) {
      return sendJson(res, 404, { error: "File not found" });
    }

    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream"
    });
    res.end(fileBuffer);
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let rawData = "";

    req.on("data", (chunk) => {
      rawData += chunk;
    });

    req.on("end", () => {
      try {
        resolve(JSON.parse(rawData || "{}"));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    req.on("error", reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const fileContents = fs.readFileSync(envPath, "utf8");
  for (const line of fileContents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getAiProvider() {
  if (process.env.GEMINI_API_KEY) {
    return "gemini";
  }

  if (process.env.OPENAI_API_KEY) {
    return "openai";
  }

  return "";
}
