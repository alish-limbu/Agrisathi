const languageSelect = document.getElementById("language");
const year = document.getElementById("year");
year.textContent = new Date().getFullYear();

function showResult(element, message, type = "") {
  element.className = "result " + type;
  element.replaceChildren();
  const box = document.createElement("div");
  box.className = type === "error" ? "" : "result-content";
  box.textContent = message;
  element.appendChild(box);
}

async function sendRequest(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data;
}

document.getElementById("chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("chat-submit");
  const result = document.getElementById("chat-result");
  const message = document.getElementById("question").value.trim();
  if (!message) return;

  button.disabled = true;
  button.textContent = "Thinking...";
  showResult(result, "AgriSathi is preparing an answer...", "loading");

  try {
    const data = await sendRequest("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, language: languageSelect.value })
    });
    showResult(result, data.answer);
  } catch (error) {
    showResult(result, error.message, "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Ask AI <span>→</span>';
  }
});

const imageInput = document.getElementById("crop-image");
imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];
  const preview = document.getElementById("image-preview");
  document.getElementById("file-label").textContent = file ? file.name : "Choose crop image";
  if (!file) {
    preview.hidden = true;
    preview.removeAttribute("src");
    return;
  }
  if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
  const objectUrl = URL.createObjectURL(file);
  preview.dataset.objectUrl = objectUrl;
  preview.src = objectUrl;
  preview.hidden = false;
});

document.getElementById("analyze-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("analyze-submit");
  const result = document.getElementById("analyze-result");
  const file = imageInput.files[0];
  if (!file) {
    showResult(result, "Please choose a crop image first.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("cropImage", file);
  formData.append("crop", document.getElementById("crop").value.trim());
  formData.append("location", document.getElementById("location").value.trim());
  formData.append("language", languageSelect.value);

  button.disabled = true;
  button.textContent = "Reviewing image...";
  showResult(result, "The image is being reviewed. This may take a few moments.", "loading");

  try {
    const data = await sendRequest("/api/analyze", { method: "POST", body: formData });
    showResult(result, data.answer);
  } catch (error) {
    showResult(result, error.message, "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Review image <span>→</span>';
  }
});
