import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const docs = /^\/docs(?:\/|$)/.test(location.pathname);
const { default: Page } = docs ? await import("./Docs.jsx") : await import("./App.jsx");
createRoot(document.getElementById("root")).render(<StrictMode><Page /></StrictMode>);
