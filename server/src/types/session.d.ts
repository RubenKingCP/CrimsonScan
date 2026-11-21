import "express-session";

declare module "express-session" {
    interface SessionData {
        userId: string;
        stateToken: string;
        sessionVersion: number;
    }
}