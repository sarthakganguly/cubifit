// /src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css";
import "./i18n";
import { initializeDatabase, flushDatabase } from "./db";

const initApp = async () => {
  // One-time cleanup for fresh test user onboarding (or when requested via ?reset=true)
  const RESET_KEY = "cubifit_user_dbs_cleaned_v1";
  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const forceReset = urlParams?.get("reset") === "true";

  if (typeof window !== "undefined" && (!localStorage.getItem(RESET_KEY) || forceReset)) {
    console.log("Cleaning user databases for fresh test onboarding...");
    await flushDatabase();
    localStorage.setItem(RESET_KEY, "true");
    if (forceReset) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  await initializeDatabase();

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
};

initApp();