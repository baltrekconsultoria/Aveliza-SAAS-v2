import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./features/auth";
import {
  AnalyticsIdentityBridge,
  AnalyticsProvider,
} from "./features/analytics";
import { AppRouter } from "./features/routing";
import { CreationSuccessProvider } from "./components/creationSuccess/CreationSuccessProvider";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AnalyticsProvider>
      <BrowserRouter>
        <AuthProvider>
          <AnalyticsIdentityBridge />

          <CreationSuccessProvider>
            <AppRouter />
          </CreationSuccessProvider>
        </AuthProvider>
      </BrowserRouter>
    </AnalyticsProvider>
  </StrictMode>,
);