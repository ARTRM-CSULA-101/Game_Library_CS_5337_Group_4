import { supabase } from "./supabase-client.js";

const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const logoutButton = document.getElementById("logout-button");

const account = document.getElementById("account");
const userInfo = document.getElementById("user-info");

const message = document.getElementById("login-message")
  ?? document.getElementById("signup-message");

// Update account information on either page.
supabase.auth.onAuthStateChange((event, session) => {
  const user = session?.user;

  if (loginForm) loginForm.hidden = Boolean(user);
  if (signupForm) signupForm.hidden = Boolean(user);
  if (account) account.hidden = !user;

  if (userInfo) {
    userInfo.textContent = user
      ? `Logged in as ${user.email}`
      : "";
  }
});

// Only set up signup on the signup page.
if (signupForm) {
  const signupButton = document.getElementById("signup-btn");

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("new-email").value.trim();
    const password = document.getElementById("new-password").value;
    const confirmation =
      document.getElementById("confirm-password").value;

    if (password !== confirmation) {
      message.textContent = "Passwords do not match.";
      return;
    }

    signupButton.disabled = true;
    message.textContent = "Creating your account...";

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password
      });

      if (error) throw error;

      signupForm.reset();

      if (data.session) {
        window.location.href = "./login.html";
      } else {
        message.textContent =
          "Check your email for a confirmation link.";
      }
    } catch (error) {
      message.textContent = error.message || "Unable to sign up.";
    } finally {
      signupButton.disabled = false;
    }
  });
}

// Only set up login on the login page.
if (loginForm) {
  const loginButton = document.getElementById("login-btn");

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const passwordInput = document.getElementById("password");

    loginButton.disabled = true;
    message.textContent = "Logging in...";

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput.value
      });

      if (error) throw error;

      passwordInput.value = "";
      message.textContent = "Login successful!";
    } catch (error) {
      message.textContent = error.message || "Unable to log in.";
    } finally {
      loginButton.disabled = false;
    }
  });
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      message.textContent = "You have logged out.";
    } catch (error) {
      message.textContent = error.message || "Unable to log out.";
    } finally {
      logoutButton.disabled = false;
    }
  });
}