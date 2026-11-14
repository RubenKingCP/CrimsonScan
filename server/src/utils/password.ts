import bcrypt from "bcryptjs";

// SALT ROUNDS: Each one doubles hashing time
const SALT_ROUNDS = 12;

// Password hash function
export async function hashPassword(password : string): Promise<string> {
    // Salt generation: Random using the cost
    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    // Hash generation: password + salt -> hash
    const hash = await bcrypt.hash(password, salt);

    return hash;
}

// Password verification
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

