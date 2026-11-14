import { hashPassword, verifyPassword } from "../utils/password.js";

const password = "secretpassword";

const hashed = await hashPassword(password);

console.log(hashed);

const verifiedPass = await verifyPassword(password, hashed);

console.log(verifiedPass);

const hash = await hashPassword("supersecret123");   // ← this string IS "the hash"
console.log(hash);                                    // $2b$12$....

console.log(await verifyPassword("supersecret123", hash));  // right password → ?
console.log(await verifyPassword("wrongpassword1", hash));  // wrong password → ?