const chatLog = document.getElementById("chatLog");
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const chatTitle = document.getElementById("chatTitle");
const statusPill = document.getElementById("statusPill");
const contactEmail = document.getElementById("contactEmail");
const contactPhone = document.getElementById("contactPhone");

initialize();

async function initialize() {
  try {
    const [healthRes, universityRes] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/university")
    ]);

    const health = await healthRes.json();
    const university = await universityRes.json();
    const providerLabel = health.provider ? `${capitalize(health.provider)} AI` : "AI";

    chatTitle.textContent = university.universityName;
    statusPill.textContent = health.aiEnabled ? `${providerLabel} enabled` : "Knowledge-base mode";
    contactEmail.textContent = university.contacts.supportEmail;
    contactPhone.textContent = university.contacts.phone;

    addMessage("bot", university.welcomeMessage);
    addMessage(
      "meta",
      health.aiEnabled
        ? `This assistant is using university context with a ${providerLabel} response layer.`
        : "This assistant is running in fallback mode with built-in university answers."
    );
  } catch (error) {
    console.error(error);
    chatTitle.textContent = "University Assistant";
    statusPill.textContent = "Offline";
    addMessage("bot", "The chatbot could not load its university profile. Please refresh and try again.");
  }
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();

  if (!message) {
    return;
  }

  addMessage("user", message);
  messageInput.value = "";
  setPending(true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message })
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Request failed.");
    }

    addMessage("bot", payload.reply);
  } catch (error) {
    console.error(error);
    addMessage("bot", "Something went wrong while sending that message. Please try again.");
  } finally {
    setPending(false);
    messageInput.focus();
  }
});

function addMessage(role, text) {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  message.textContent = text;
  chatLog.appendChild(message);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function setPending(isPending) {
  sendButton.disabled = isPending;
  sendButton.textContent = isPending ? "Sending..." : "Send";
  messageInput.disabled = isPending;
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
