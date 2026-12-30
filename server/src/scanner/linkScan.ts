import type { Types } from "mongoose";
import { Finding } from "../model/Finding.js";
import type { CodeLink, CodeRoute } from "../types/codeMap.js";
import { linkFinding, type CodeFindingRef } from "./linkFindings.js";
import type { ScannedCommit } from "./semgrepFindings.js";

/** What linkScanToCode needs from the code scan (a lean Scan document). */
export type CodeScanForLinking = {
  readonly _id: Types.ObjectId;
  readonly repo: { readonly owner: string; readonly name: string; readonly sha: string };
  readonly codeRoutes: readonly CodeRoute[];
};

/** How many website findings got at least one link. */
export type LinkResult = {
  readonly linkedFindings: number;
  readonly totalFindings: number;
};

/**
 * Links every finding of a website scan to the code of a code scan, and stores
 * the links on the website findings (`codeLinks`). Running it again replaces
 * the old links, so the user can link to a newer code scan.
 * Reads only stored data: no request goes to GitHub or to the website.
 *
 * @param websiteScanId - A completed light/standard scan of the user.
 * @param codeScan - A completed code scan of the same user, with its route map.
 * @returns How many findings got links.
 * @example
 * const { linkedFindings } = await linkScanToCode(scan._id, codeScan);
 */
export async function linkScanToCode(websiteScanId: Types.ObjectId, codeScan: CodeScanForLinking): Promise<LinkResult> {
  const commit: ScannedCommit = { owner: codeScan.repo.owner, repo: codeScan.repo.name, sha: codeScan.repo.sha };

  const codeRows = await Finding.find(
    { scanId: codeScan._id, filePath: { $exists: true }, lineNumber: { $exists: true } },
    { ruleId: 1, title: 1, cweId: 1, filePath: 1, lineNumber: 1, endLineNumber: 1, url: 1 },
  ).lean();
  const codeFindings: CodeFindingRef[] = codeRows.flatMap((f): CodeFindingRef[] =>
    f.filePath == null || f.lineNumber == null
      ? []
      : [{
          id: f._id.toString(),
          ruleId: f.ruleId,
          title: f.title,
          cweId: f.cweId ?? undefined,
          filePath: f.filePath,
          lineNumber: f.lineNumber,
          endLineNumber: f.endLineNumber ?? f.lineNumber,
          url: f.url,
        }],
  );

  const websiteRows = await Finding.find({ scanId: websiteScanId }, { url: 1, ruleId: 1, cweId: 1 }).lean();
  let linkedFindings = 0;
  const ops = websiteRows.map((f) => {
    const links: CodeLink[] = linkFinding(
      { url: f.url, ruleId: f.ruleId, cweId: f.cweId ?? undefined },
      codeScan.codeRoutes,
      codeFindings,
      commit,
    );
    if (links.length > 0) linkedFindings++;
    return { updateOne: { filter: { _id: f._id }, update: { $set: { codeLinks: links } } } };
  });
  if (ops.length > 0) await Finding.bulkWrite(ops);

  return { linkedFindings, totalFindings: websiteRows.length };
}
