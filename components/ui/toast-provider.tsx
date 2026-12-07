"use client";

import { Toaster } from "react-hot-toast";

export function ToastProvider() {
  return (
    <Toaster
      position="top-center"
      toastOptions={{
        duration: 4000,
        style: {
          background: "var(--surface-elevated)",
          color: "var(--foreground)",
          border: "1px solid var(--control-border)",
          borderRadius: "var(--radius-control)",
          fontFamily: "var(--font-nunito-sans)",
        },
        success: {
          iconTheme: {
            primary: "var(--success)",
            secondary: "var(--background)",
          },
        },
        error: {
          iconTheme: {
            primary: "var(--danger)",
            secondary: "var(--background)",
          },
        },
      }}
    />
  );
}
