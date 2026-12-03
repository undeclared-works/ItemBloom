# Statistical methodology v1.0.0 — beta.12 development

Approved December 3, 2026. Local classroom assessment framework, not a claim of mandatory DepEd cutoffs. Original normalized response schema and assessment files are unchanged; the workspace adds the statistical methodology version.

- N = actual examinees. Explicit blanks are scored incorrect; absent cells, invalid tokens, inconsistent population and response dimensions are rejected. Legitimate zero scores remain included. Positive-weight items are scored; zero-weight items are excluded from scored statistics but observed selections are retained. Any/All scoring remains dichotomous.
- DL = correct/N. Corrected GADGET 2022 approved operational bands: [0,.09] Very Difficult; (.09,.24] Difficult; (.24,.75] Average; (.75,.90] Easy; (.90,1] Very Easy. Original workbook still requires verification before release.
- Signed Di = upper correct/g − lower correct/g. Ebel & Frisbie (1991): negative flagged; [0,.20) poor; [.20,.30) marginal; [.30,.40) good; [.40,1] very good.
- Kelley (1939): g = round(.27N), bounded to 1..floor(N/2) when N≥2. Custom legacy fractions remain available, labeled custom, not Kelley. Fractional tie weighting is an ItemBloom convention: with r remaining tail slots among t tied learners, each contributes r/t. Effective tail size remains g, independent of row order. Rank on exact weighted totals including the item; all tied scores or N<2 yield unavailable Di. N<10 is cautioned, but negative flags are preserved.
- Option frequency = selections/N; option Di = difference of weighted upper/lower selection rates. Review unselected, <5% and observed nonnegative-discriminating distractors. Multiple marks count once for each selected option and combinations are separately preserved. Frequencies may sum above 100%. T/F recognized when T is present; F-only remains ambiguous under legacy convention. Numeric responses use 0-based domain if 0 occurs, otherwise 1-based. Reject inconsistent domains.
- KR-20 = k/(k−1) × (1 − Σp(1−p)/population variance of binary total scores). Use unweighted binary scores for unequal weights. Exact integer moments: V=NΣx²−(Σx)² and KR-20=k(V−ΣCj(N−Cj))/((k−1)V). Return unavailable if N<2, k<2 or V=0. Preserve negative estimates. UT Austin classroom interpretation: ≥.90 excellent; [.80,.90) very good; [.70,.80) good; [.60,.70) somewhat low; (.50,.60) revision indicated; ≤.50 questionable. Interpret in context of test length and content.
- Mean = sum weighted scores/N; MPS = earned/possible ×100; median, min, max, range, population variance and SD use weighted scores. Counts-only input cannot reveal learner-level distribution.
- Criterion threshold default 70%, separate from proficiency. Adapted 2026–2027 Item Analysis System proficiency: below 75 Below Basic; [75,80) Developing; [80,85) Approaching Proficiency; [85,90) Proficient; ≥90 Advanced.
- Class competency mastery = mapped earned points / mapped possible points ×100. Return null for unassessed competencies. Report unmapped and excluded items. Reference bands: below 35 Least Mastered; [35,50) Moving Towards Mastery; [50,75) Nearly Mastered; [75,90) Mastered; ≥90 Highly Mastered.
- Correct-count and exclusive option-total inputs support DL, mean, MPS and mapped competency mastery; option totals also support option frequencies. Neither supports individual scores, group discrimination, reliability or proficiency. Option totals require single-choice letter keys, not All combinations.
- Advisory actions preserve independent flags; no automatic discard or alteration of answers/scores. Negative Di → Review; poor Di → Revise if sample sufficient; marginal, extreme difficulty or distractor concerns → Review; favorable evidence → Retain; unavailable Di → More data needed unless other flags warrant review.
- Exact integer units for decimal weight ranking; max 12 decimal places and total scaled weight ≤ Number.MAX_SAFE_INTEGER. Unsafe values rejected, never silently rounded. Exact ratio comparisons before threshold/mastery/proficiency classification; display rounding only.

## References
- GADGET 2022, TIA-REFERENCES and related reporting worksheets (locally supplied; original workbook verification pending).
- 2026–2027-ITEM-ANALYSIS.html (locally supplied, adapted mastery and proficiency bands).
- Kelley (1939), The Selection of Upper and Lower Groups for the Validation of Test Items; Ebel & Frisbie (1991), Essentials of Educational Measurement, 5th ed. Method summary: https://cran.r-project.org/web/packages/mcqAnalysis/refman/mcqAnalysis.html
- UT Austin Testing and Evaluation Services: https://testingservices.utexas.edu/scanning/interpreting-test-results (reliability interpretation; not its point-biserial method).
- Distractor functioning: https://doi.org/10.1007/s40037-015-0212-x and https://doi.org/10.1186/1472-6920-10-85
- KR-20/alpha equivalence for dichotomous items: https://www.washington.edu/assessment/scanning-scoring/scoring/reports/item-analysis/

## Acceptance gates
Targeted synthetic statistical tests, browser integration, file migration, importer regression, actual classroom-data verification, and offline/responsiveness acceptance before production release. Formal reports must consume the engine, not recompute rounded results. No targeted remediation or unrelated features.
