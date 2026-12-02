import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import "../index.css";
import "./widget.css";
import { Widget } from "./Widget";

// "acrylic": Windows 11 draws real frosted glass behind the page; otherwise the card brings its own.
const mode = new URLSearchParams(location.search).get("mode");
document.documentElement.dataset.glass = mode === "acrylic" ? "acrylic" : "css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Widget />
  </StrictMode>,
);
