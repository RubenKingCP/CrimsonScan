import crypto from "node:crypto";

export function hashToken(token: string): string {
  return crypto
    .createHash('sha256') 
    .update(token)          
    .digest("hex");         
}

export function createToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString('hex');              // you already wrote this line ✅
  const tokenHash = hashToken(token);          // reuse the function above
  return { token, tokenHash };
}
