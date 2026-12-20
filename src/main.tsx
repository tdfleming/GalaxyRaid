import React from "react";
import ReactDOM from "react-dom/client";
// Fonts are bundled (not loaded from Google Fonts) so the desktop app works offline.
import "@fontsource/press-start-2p/400.css";
import "@fontsource/chakra-petch/400.css";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "./index.css";
import App from "./App.tsx";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
