// client/src/app/(app)/learn/[slug]/page.tsx
// TO READ: static SERVER component for one OWASP category, e.g. /learn/a05-injection.
//  - [slug] = dynamic segment; params is a Promise (same as scans/[id]), so await it.
//  - Unknown slug -> notFound() (it throws, so TS knows `category` is defined below).
//  - generateMetadata sets the tab title per category.
//  - Prev/next links walk the same OWASP_TOP_10 array.
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ReactElement } from "react";
import {
  COVERAGE_LABEL,
  OWASP_TOP_10,
  OWASP_TOP10_URL,
  getCategoryBySlug,
  type OwaspCategory,
} from "@/lib/owasp";
import styles from "./page.module.css";

type LearnCategoryPageProps = {
  readonly params: Promise<{ slug: string }>;
};

/** Tab title: "A05 Injection · OWASP guide". */
export async function generateMetadata({ params }: LearnCategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category: OwaspCategory | undefined = getCategoryBySlug(slug);
  return { title: category ? `${category.code} ${category.name} · OWASP guide` : "OWASP guide" };
}

/** Pre-renders one page per OWASP category at build time (SSG). */
export function generateStaticParams(): readonly { slug: string }[] {
  return OWASP_TOP_10.map((category: OwaspCategory) => ({ slug: category.slug }));
}

/** Any slug not returned above -> 404 instead of rendering on demand. */
export const dynamicParams = false;

/** /learn/[slug]: one OWASP Top 10 category with examples and prevention tips. */
export default async function LearnCategoryPage({ params }: LearnCategoryPageProps): Promise<ReactElement> {
  const { slug } = await params;

  const category: OwaspCategory | undefined = getCategoryBySlug(slug);
  if (!category) notFound();

  const index: number = OWASP_TOP_10.indexOf(category);
  const prev: OwaspCategory | undefined = OWASP_TOP_10[index - 1];
  const next: OwaspCategory | undefined = OWASP_TOP_10[index + 1];

  return (
    <main className={styles.page}>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/learn">OWASP guide</Link> / {category.code}
      </nav>

      <header className={styles.head}>
        <span className={styles.code}>{category.code} · 2025</span>
        <h1 className={styles.title}>{category.name}</h1>
        <p className={styles.lead}>{category.summary}</p>
      </header>

      <section className={styles.card}>
        <h2 className={styles.h2}>What it is</h2>
        <p className={styles.text}>{category.description}</p>
      </section>

      <section className={styles.card}>
        <h2 className={styles.h2}>What can happen</h2>
        <ul className={styles.bullets}>
          {category.impact.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      {category.examples.map((example) => (
        <section key={example.title} className={styles.card}>
          <h2 className={styles.h2}>Example: {example.title}</h2>

          <div className={styles.compare}>
            <figure className={`${styles.snippet} ${styles.bad}`}>
              <figcaption className={styles.label}>✕ Vulnerable</figcaption>
              <pre className={styles.pre}>
                <code>{example.bad}</code>
              </pre>
            </figure>

            <figure className={`${styles.snippet} ${styles.good}`}>
              <figcaption className={styles.label}>✓ Fixed</figcaption>
              <pre className={styles.pre}>
                <code>{example.good}</code>
              </pre>
            </figure>
          </div>

          <p className={styles.note}>{example.note}</p>
        </section>
      ))}

      <section className={styles.card}>
        <h2 className={styles.h2}>How to prevent it</h2>
        <ul className={`${styles.bullets} ${styles.checks}`}>
          {category.prevention.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <section className={styles.card}>
        <div className={styles.detectsHead}>
          <h2 className={styles.h2}>What CrimsonScan checks</h2>
          <span className={`${styles.coverage} ${styles[category.coverage]}`}>
            {COVERAGE_LABEL[category.coverage]}
          </span>
        </div>
        <p className={styles.text}>{category.detects}</p>
        <p className={styles.more}>
          <a href={OWASP_TOP10_URL} target="_blank" rel="noopener noreferrer" className={styles.ext}>
            Read more on owasp.org ↗
          </a>
        </p>
      </section>

      <nav className={styles.pager} aria-label="Other categories">
        {prev ? (
          <Link href={`/learn/${prev.slug}`} className={styles.pagerLink}>
            <span className={styles.pagerHint}>← Previous</span>
            {prev.code} {prev.name}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/learn/${next.slug}`} className={`${styles.pagerLink} ${styles.pagerNext}`}>
            <span className={styles.pagerHint}>Next →</span>
            {next.code} {next.name}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}
