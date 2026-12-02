"use client";

import { createAuthClient } from "@neon/auth/next";

/** Uses the same-origin auth proxy; provider configuration and cookie signing secrets stay server-side. */
export const authClient = createAuthClient();
