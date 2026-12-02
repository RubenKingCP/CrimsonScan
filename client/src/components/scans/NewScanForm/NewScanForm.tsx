"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createScan } from "@/api/scans";
import { ApiError } from "@/api/error";
import type { ScanType } from "@/types/scan";
import styles from "./NewScanForm.module.css";
import type { ReactElement } from "react";

type ScanOption = {
  readonly value: ScanType;
  readonly title: string;
  readonly time: string;
  readonly description: string;
};

/* `as const` + readonly: the list can never be mutated at runtime. */
const SCAN_OPTIONS: readonly ScanOption[] = [
  {
    value: "light",
    title: "Quick",
    time: "~5-7min sec",
    description: "Nuclei · headers, cookies, HTTPS, exposed files, misconfigurations.",
  },
  {
    value: "heavy",
    title: "Full",
    time: "~10–20 min",
    description: "OWASP ZAP · crawls the whole site and tests for SQLi, XSS and more.",
  },
];

const GENERIC_ERROR = "Something went wrong. Please try again." as const;

/** Form that starts a new scan and redirects to its detail page. */
export default function NewScanForm(): React.JSX.Element {
  const router = useRouter();
  const [target, setTarget] = useState<string>("");
  const [type, setType] = useState<ScanType>("light");
  const [allowed, setAllowed] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    
    if (!allowed) return;
    
    e.preventDefault(); // stop the browser's full-page form POST
    setError(null);
    setLoading(true);

    // Trim ONCE, here. The server's zod schema validates the URL itself,
    // so we don't duplicate URL rules on the client.
    const url: string = target.trim();

    try {
      // 201 -> { message, scanId }
      const { scanId } = await createScan(url, type);
      // Do NOT setLoading(false) here: the button stays disabled
      // while Next navigates, so the user can't double-submit.
      router.push(`/scans/${scanId}`);
    } catch (err: unknown) {
      // err is `unknown`: narrow it before reading .message.
      // ApiError covers 400 (bad URL / SSRF block) and 409 (a scan is already running).
      setError(err instanceof ApiError ? err.message : GENERIC_ERROR);
      setLoading(false); // only on failure, so the user can try again
    }
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit} noValidate>
      <label className={styles.label} htmlFor="target">
        Site URL
      </label>
      <input
        id="target"
        name="target"
        type="url"
        inputMode="url"
        autoComplete="url"
        placeholder="https://my-site.com"
        className={styles.input}
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        required
        aria-invalid={error !== null}
        aria-describedby={error !== null ? "scan-error" : undefined}
      />

      {/* fieldset + legend = the accessible way to group radio buttons */}
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>Scan type</legend>
        <div className={styles.options}>
          {SCAN_OPTIONS.map((opt) => (
            /* The whole card is a <label>, so clicking anywhere selects the radio. */
            <label
              key={opt.value}
              className={`${styles.option} ${type === opt.value ? styles.selected : ""}`}
            >
              <input
                type="radio"
                name="type"
                value={opt.value}
                checked={type === opt.value}
                onChange={() => setType(opt.value)}
                className={styles.radio}
              />
              <span className={styles.optionHead}>
                <span className={styles.optionTitle}>{opt.title}</span>
                <span className={styles.optionTime}>{opt.time}</span>
              </span>
              <span className={styles.optionDesc}>{opt.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className={styles.check}>
        <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
        <span>
          I own this site or have written permission to scan it. A full scan sends real test attacks.
        </span>
      </label>

      {error !== null && (
        <p id="scan-error" role="alert" className={styles.error}>
          {error}
        </p>
      )}

      <div className={styles.actions}>
        <Link href="/scans" className={styles.secondary}>
          Cancel
        </Link>
        <button
          type="submit"
          className={styles.primary}
          disabled={loading || !allowed || target.trim() === ""}
        >
          {loading ? "Starting…" : "Start scan"}
        </button>
      </div>
    </form>
  );
}
