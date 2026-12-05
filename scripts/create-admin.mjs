
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

const EMAIL = "martingerardoc56@gmail.com";

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error("Run this script from an interactive terminal."));
      return;
    }

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();

    let value = "";

    function cleanup() {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdout.write("\n");
    }

    function onData(character) {
      if (character === "\u0003") {
        cleanup();
        reject(new Error("Operation cancelled."));
        return;
      }

      if (character === "\r" || character === "\n") {
        cleanup();
        resolve(value);
        return;
      }

      if (character === "\u007f" || character === "\b") {
        value = value.slice(0, -1);
        return;
      }

      if (character >= " ") {
        value += character;
      }
    }

    stdin.on("data", onData);
  });
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [EMAIL],
    );

    if (existing.rows.length > 0) {
      console.log(`An account with ${EMAIL} already exists.`);
      console.log("No changes were made.");
      return;
    }

    const terminal = readline.createInterface({
      input: stdin,
      output: stdout,
    });

    const name = (
      await terminal.question("Administrator name: ")
    ).trim();

    terminal.close();

    if (!name) {
      throw new Error("Administrator name cannot be empty.");
    }

    const password = await askHidden("New password: ");

    if (password.length < 12) {
      throw new Error("Password must contain at least 12 characters.");
    }

    const confirmation = await askHidden("Confirm password: ");

    if (password !== confirmation) {
      throw new Error("Passwords do not match.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role`,
      [name, EMAIL, passwordHash],
    );

    if (result.rows.length === 0) {
      console.log("The account already exists. No changes were made.");
      return;
    }

    console.log("\nAdministrator created successfully.");
    console.log(`Email: ${result.rows[0].email}`);
    console.log(`Role: ${result.rows[0].role}`);
    console.log("Password stored as a bcrypt hash.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("\nAdministrator creation failed:", error.message);
  process.exitCode = 1;
});
