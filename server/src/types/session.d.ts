import "express-session";
import type { OAuthProvider } from "../utils/oauth.ts";

declare module "express-session" {
    interface SessionData {
        userId: string;
        sessionVersion: number;
        oauth?: Partial<Record<OAuthProvider, {
            state: string; 
            codeVerifier: string
        }>>;
    }
}