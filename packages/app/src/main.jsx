import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// "/" is the public site, read live from qorechain-diana. "/docs" is the handbook.
// "/local" is the full voting flow (create, vote, close, unseal) against a local Fhish devchain.
const path = location.pathname;
const local = path === "/local" || path === "/local/";
const docs = /^\/docs(?:\/|$)/.test(path);
if (local) await import("./styles.css");
const page = local ? import("./App.jsx") : docs ? import("./Docs.jsx") : import("./public/Public.jsx");
const { default: Page } = await page;
createRoot(document.getElementById("root")).render(<StrictMode><Page /></StrictMode>);
