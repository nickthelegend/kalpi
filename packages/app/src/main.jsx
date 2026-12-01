import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const docs = /^\/docs(?:\/|$)/.test(location.pathname);
const page = location.pathname === "/diana" ? import("./Diana.jsx")
  : docs ? import("./Docs.jsx") : import("./App.jsx");
const { default: Page } = await page;
createRoot(document.getElementById("root")).render(<StrictMode><Page /></StrictMode>);
