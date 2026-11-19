import { createRoot } from "react-dom/client";
import { Frame, QaView } from "./QaView";
import "./style.css";

const root = createRoot(document.getElementById("root")!);

if (import.meta.env.MODE === "sharepoint-live") {
  void import("./live").then(({ LiveQa }) => root.render(<LiveQa />));
} else {
  void import("./fixtures").then(({ loadFixtureSnapshot }) => {
    root.render(<Frame><QaView snapshot={loadFixtureSnapshot()} /></Frame>);
  });
}
