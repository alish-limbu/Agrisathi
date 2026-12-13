require("dotenv").config();

const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const API_KEY = process.env.GEMINI_API_KEY;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a minute and try again." }
});
app.use("/api/", apiLimiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Please upload a JPG, PNG, or WEBP image."));
    }
    cb(null, true);
  }
});

async function askGemini(contents) {
  if (!API_KEY) {
    const error = new Error("The server administrator has not configured GEMINI_API_KEY.");
    error.status = 503;
    throw error;
  }

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(MODEL) +
    ":generateContent?key=" +
    encodeURIComponent(API_KEY);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 900 }
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Gemini API error:", response.status, data?.error?.message);
    const error = new Error("The AI service could not complete the request. Check the server API configuration and try again.");
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }

  const answer = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("\n")
    .trim();

  if (!answer) {
    const error = new Error("The AI service returned an empty response. Please try again.");
    error.status = 502;
    throw error;
  }
  return answer;
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "AgriSathi AI", apiConfigured: Boolean(API_KEY) });
});

app.post("/api/chat", async (req, res, next) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const language = req.body?.language === "hi" ? "Hindi" : "English";

    if (!message || message.length > 3000) {
      return res.status(400).json({ error: "Enter a question (maximum 3,000 characters)." });
    }

    const prompt = [
      "You are AgriSathi AI, a careful agricultural information assistant.",
      "Reply in " + language + ". Use simple language and clear numbered steps where useful.",
      "Ask for crop, location, growth stage, and symptoms when important details are missing.",
      "Do not claim certainty from incomplete information. Distinguish likely causes from confirmed diagnosis.",
      "For pesticide or fertilizer advice, avoid unsafe or unverified dosages. Tell the user to follow the product label and local agricultural extension guidance.",
      "For severe crop loss or uncertain disease, recommend contacting a local agriculture officer or qualified agronomist.",
      "User question: " + message
    ].join("\n\n");

    const answer = await askGemini([{ role: "user", parts: [{ text: prompt }] }]);
    res.json({ answer });
  } catch (error) {
    next(error);
  }
});

app.post("/api/analyze", upload.single("cropImage"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Choose a crop image first." });
    }

    const language = req.body?.language === "hi" ? "Hindi" : "English";
    const crop = String(req.body?.crop || "Not specified").slice(0, 100);
    const location = String(req.body?.location || "Not specified").slice(0, 150);

    const prompt = [
      "You are assisting with a preliminary visual assessment of a crop photograph.",
      "Respond in " + language + ".",
      "Crop: " + crop + ". Location: " + location + ".",
      "Describe only visible symptoms. Give up to three possible causes, explain uncertainty, and suggest low-risk immediate care and prevention.",
      "Do not present an image-based guess as a confirmed diagnosis. Do not prescribe chemical dosages or invent product labels.",
      "If the image is unclear or insufficient, say so and request a clearer close-up plus a whole-plant photo.",
      "Use these headings: Observations, Possible causes, Suggested next steps, When to contact an expert."
    ].join("\n");

    const answer = await askGemini([{
      role: "user",
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: req.file.mimetype,
            data: req.file.buffer.toString("base64")
          }
        }
      ]
    }]);

    res.json({ answer });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  const status = error.status || (error instanceof multer.MulterError ? 400 : 500);
  if (status >= 500) console.error(error.message);
  res.status(status).json({
    error: status === 500 ? "Something went wrong on the server. Please try again." : error.message
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log("AgriSathi AI running at http://localhost:" + PORT);
});
