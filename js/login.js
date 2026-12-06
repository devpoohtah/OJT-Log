
import { auth } from "./firebase-config.js";

import {
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import { ICONS, makeThemeButton } from "./icons.js";
import { setLoading, friendlyError } from "./ui.js";

document.getElementById("themeSlot")?.append(makeThemeButton());

// Show / hide password
const passwordInput = document.getElementById("password");
const passwordToggle = document.getElementById("togglePassword");

function renderPasswordToggle() {
  const visible = passwordInput.type === "text";
  passwordToggle.innerHTML = visible ? ICONS.eyeOff : ICONS.eye;
  passwordToggle.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  passwordToggle.setAttribute("aria-pressed", String(visible));
}

passwordToggle.addEventListener("click", () => {
  passwordInput.type = passwordInput.type === "password" ? "text" : "password";
  renderPasswordToggle();
});
renderPasswordToggle();

const form = document.getElementById("loginForm");
const message = document.getElementById("loginMessage");
const loginButton = document.getElementById("loginButton");
let signingIn = false;

const BAD_CREDENTIALS = new Set([
  "auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"
]);

function loginErrorMessage(error) {
  if (BAD_CREDENTIALS.has(error.code)) return "Login failed. Check your email and password.";
  if (error.code === "auth/too-many-requests") {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return friendlyError(error, "Couldn't sign in. Please try again.");
}

onAuthStateChanged(auth, user => {
  if (user) {
    window.location.replace("dashboard.html");
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (signingIn) return;             // ignore a double click / double Enter

  signingIn = true;
  message.textContent = "";
  setLoading(loginButton, true, "Signing in...");

  try {
    await signInWithEmailAndPassword(
      auth,
      document.getElementById("email").value.trim(),
      document.getElementById("password").value
    );

    window.location.replace("dashboard.html");   // button keeps loading until the page changes

  } catch (error) {
    console.error("Login error:", error.code, error.message);
    message.textContent = loginErrorMessage(error);
    setLoading(loginButton, false);
    signingIn = false;
  }
});

// ---------------------------------------------------------------------------
// Request access: emails the request to the admin through Web3Forms.
// The access key is public by design (it only lets people send emails to the inbox).
// ---------------------------------------------------------------------------

const WEB3FORMS_KEY = "34603812-e352-433c-bbbd-d5f3f011c12a";
const REQUEST_COOLDOWN_MS = 60 * 60 * 1000;      // one request per browser per hour
const REQUEST_STORAGE_KEY = "ojt-access-request";

const loginView = document.getElementById("loginView");
const requestView = document.getElementById("requestView");
const cardSubtitle = document.getElementById("cardSubtitle");
const requestForm = document.getElementById("requestForm");
const requestName = document.getElementById("requestName");
const requestEmail = document.getElementById("requestEmail");
const requestButton = document.getElementById("requestButton");
const requestMessage = document.getElementById("requestMessage");
let sendingRequest = false;

const SUBTITLE_LOGIN = cardSubtitle.textContent;

function showView(name) {
  const showingRequest = name === "request";
  loginView.hidden = showingRequest;
  requestView.hidden = !showingRequest;
  cardSubtitle.textContent = showingRequest
    ? "Request an account. You'll get an email once it's ready."
    : SUBTITLE_LOGIN;
  (showingRequest ? requestName : document.getElementById("email")).focus();
}

document.getElementById("showRequest").addEventListener("click", () => showView("request"));
document.getElementById("showLogin").addEventListener("click", () => showView("login"));

function requestFailed(text) {
  requestMessage.className = "message";
  requestMessage.textContent = text;
}

function requestSent() {
  requestMessage.className = "message is-success";
  requestMessage.textContent = "Request sent. You'll get an email once your account is ready.";
  requestName.disabled = true;
  requestEmail.disabled = true;
  requestButton.disabled = true;
}

requestForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (sendingRequest) return;

  const name = requestName.value.trim();
  const email = requestEmail.value.trim();

  if (name.length < 2) return requestFailed("Please enter your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return requestFailed("Please enter a valid email address.");

  // one request per browser per hour
  let lastSent = 0;
  try { lastSent = Number(localStorage.getItem(REQUEST_STORAGE_KEY)) || 0; } catch {}
  if (Date.now() - lastSent < REQUEST_COOLDOWN_MS) {
    return requestFailed("You already sent a request. Please wait for an email back.");
  }

  // bots tick the hidden box: pretend it worked and send nothing
  if (document.getElementById("botcheck").checked) return requestSent();

  sendingRequest = true;
  requestMessage.textContent = "";
  setLoading(requestButton, true, "Sending...");

  try {
    const response = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: "OJT Tracker access request",
        from_name: "OJT Tracker",
        name,
        email,
        message: `${name} (${email}) is requesting an account for OJT Tracker.`
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.message || `Request failed (${response.status})`);
    }

    try { localStorage.setItem(REQUEST_STORAGE_KEY, String(Date.now())); } catch {}
    setLoading(requestButton, false);
    requestSent();

  } catch (error) {
    console.error("Access request failed:", error);
    setLoading(requestButton, false);
    requestFailed(friendlyError(error, "Couldn't send your request. Please try again later."));
  } finally {
    sendingRequest = false;
  }
});