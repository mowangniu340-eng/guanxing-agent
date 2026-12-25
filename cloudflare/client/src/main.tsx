import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initTheme } from "./theme";
import { initAnalytics } from "./analytics";
import "./theme.css";

initTheme();
initAnalytics();
const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing root element");
}

createRoot(rootEl).render(
  <StrictMode>
    <div className="hatch-space-root" data-generated-space-root="">
      <App />
    </div>
  </StrictMode>,
);
