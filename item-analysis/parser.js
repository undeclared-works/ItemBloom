/* ItemBloom CSV normalization - deterministic, offline, no dependencies.
 * Provider-specific schemas can be added as verified real exports become available.
 */
(function (root, factory) {
  const api = factory(root.ItemBloomStatProfile||(typeof require==='function'?require('./statistical-profile.js'):null));
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ItemBloomParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (profiles) {
  'use strict';
  const MAX_BYTES = 15 * 1024 * 1024;
  const MAX_ROWS = 20000;
  const MAX_COLUMNS = 1200;
  const ANSWER_RE = /^(?:[A-J]|T|F|TRUE|FALSE|(?:10|[0-9]))$/i;
  const ID_HEADER = /^(?:roster\s*(?:no\.?|number|id)?|roll\s*(?:no\.?|number)?|student\s*(?:id|no\.?|number)|zipgrade\s*id|learner\s*(?:id|no\.?|number)|registration\s*(?:no\.?|number)|id|no\.?)$/i;
  const clean = x => String(x == null ? '' : x).trim().replace(/\s+/g, ' ');
  const norm = x => clean(x).replace(/[\uFEFF]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function parseCSV(text,delimiter){
    if(typeof text!=='string'||!text.trim())throw new Error('The file is empty.');
    const shared=globalThis.ItemBloomCSV||(typeof require==='function'?require('../csv.js'):null);
    if(!shared)throw new Error('Local CSV parser is unavailable. Reopen the application.');
    const rows=[];const collect=row=>{if(row.some(x=>clean(x)))rows.push(row);if(rows.length>MAX_ROWS)throw new Error('CSV has too many rows (limit: 20,000).');};
    const reader=delimiter?shared.csvRows(collect,{delimiter,maxColumns:MAX_COLUMNS}):shared.autoRows(collect,{maxColumns:MAX_COLUMNS});
    reader.feed(text);reader.finish();
    if(rows.length<2)throw new Error('CSV needs a header and at least one learner row.');
    return {rows,delimiter:delimiter||reader.delimiter};
  }
  function questionNumber(header) {
    const s = norm(header);
    if (!s || /\b(?:correct|score|points?|mark|percent|key|weight|mapping|tag|tagged)\b/.test(s)) return null;
    const patterns = [
      /^(?:q|question|item|response|answer|choice|option)\s*0*(\d+)\s*(?:response|answer|choice|option|selected|selection|marked)?$/,
      /^0*(\d+)\s*(?:response|answer|choice|option)$/,
      /^0*(\d+)$/,
      /^q\s*0*(\d+)\s*options?$/
    ];
    for (const re of patterns) { const m = s.match(re); if (m && Number(m[1]) >= 1 && Number(m[1]) <= 500) return Number(m[1]); }
    return null;
  }
  function keyToken(raw) {
    const s = clean(raw).toUpperCase();
    if (!s) return [];
    // Multiple accepted single-choice alternatives. Never infer alternatives from an individual response.
    const parts = s.split(/\s*(?:\||\/|;|\bor\b|,)\s*/).filter(Boolean);
    if (parts.length === 1 && /^[A-J]{2,10}$/.test(parts[0]) && new Set(parts[0]).size === parts[0].length) return [...parts[0]];
    if (parts.length > 10 || !parts.every(p => ANSWER_RE.test(p))) return null;
    return [...new Set(parts.map(p => p === 'TRUE' ? 'T' : p === 'FALSE' ? 'F' : p))];
  }
  function responseToken(raw) {
    const s = clean(raw).toUpperCase();
    if (!s || /^(?:UNANSWERED|BLANK|NO RESPONSE|NO ANSWER|N\/A|NA|-)$/i.test(s)) return {value:'',valid:true};
    if (s === 'TRUE') return {value:'T',valid:true};
    if (s === 'FALSE') return {value:'F',valid:true};
    if (ANSWER_RE.test(s)) return {value:s,valid:true};
    // ZipGrade can record two or more shaded bubbles, e.g. BC or CD.
    // Preserve the evidence; in single-choice mode it earns no credit.
    const joined=s.replace(/[\s,;|/+&]+/g,'');
    if (/^[A-J]{2,10}$/.test(joined) && new Set(joined).size===joined.length) return {value:[...joined].sort().join(''),valid:true,multiple:true};
    return {value:clean(raw),valid:false};
  }
  // ZipGrade's real Full Data CSV stores each item as four sibling columns:
  // StuN (raw learner mark), PriKeyN (official answer), PointsN (earned),
  // MarkN (C/X). These are NOT four competing question-answer columns.
  function zipGradeFullColumns(headers) {
    const groups = new Map();
    headers.forEach((raw, col) => {
      const m = clean(raw).match(/^(Stu|PriKey|Points|Mark)\s*0*(\d+)$/i);
      if (!m) return;
      const n = Number(m[2]);
      if (!Number.isInteger(n) || n < 1 || n > 500) return;
      if (!groups.has(n)) groups.set(n, {});
      const field = {stu:'stu',prikey:'key',points:'points',mark:'mark'}[m[1].toLowerCase()];
      const entry = groups.get(n);
      if (entry[field] !== undefined) throw new Error(`ZipGrade has two ${m[1]} columns for item ${n}.`);
      entry[field] = col;
    });
    if (!groups.size || !groups.has(1) || !groups.get(1).hasOwnProperty('stu') ||
        !groups.get(1).hasOwnProperty('key')) return null;
    const numbers = [...groups.keys()].sort((a,b)=>a-b);
    if (numbers.some((n,i)=>n!==i+1)) throw new Error('ZipGrade item numbers are missing or out of sequence.');
    for (const n of numbers) {
      const fields = groups.get(n);
      if (!['stu','key','points','mark'].every(t=>fields[t]!==undefined)) {
        throw new Error(`ZipGrade item ${n} is missing a Stu, PriKey, Points or Mark column.`);
      }
    }
    return numbers.map(n=>groups.get(n));
  }
  function extractZipGradeFull(rows, filename, headerIndex, blocks) {
    const headers = rows[headerIndex];
    const normalized = headers.map(norm);
    const column = (key) => normalized.indexOf(norm(key));
    const firstCol = column('FirstName'), lastCol = column('LastName');
    const studentCol = column('StudentID'), customCol = column('CustomID');
    const earnedCol = column('Earned Points'),sectionCol=normalized.findIndex(h=>/^(quizclass|section|class)$/i.test(h));
    const warnings = [], learners = [], seenRoster = new Set();
    let invalid=0, blank=0, multi=0, nameless=0, anonymousRoster=0, skipped=0, sourceScoreDiff=0;
    const allKeys = blocks.map(()=>new Set());
    for (let ri=headerIndex+1; ri<rows.length; ri++) {
      const row=rows[ri];
      const responseCols=blocks.map(b=>b.stu);
      if(labeledNonLearner(row,headers,responseCols,KEY_ROW_LABEL)||
          labeledNonLearner(row,headers,responseCols,/^(?:grand\s+total|totals?|averages?|mean)\s*:?$/i)){skipped++;continue;}
      // An empty row is never an examinee.
      if (!row.some(v=>clean(v)) || (!blocks.some(b=>
          [b.stu,b.key,b.points,b.mark].some(col=>clean(row[col]))) &&
          ![firstCol,lastCol,studentCol,customCol,earnedCol].some(col=>col>=0&&clean(row[col])))) {skipped++;continue;}
      const answers = blocks.map((b,j) => {
        const parsed=responseToken(row[b.stu]);
        if (!parsed.valid) invalid++;
        else if (!parsed.value) blank++;
        else if (parsed.multiple) multi++;
        const rawKey = clean(row[b.key]);
        if (rawKey) allKeys[j].add(rawKey.toUpperCase());
        return parsed.value;
      });
      const first=firstCol>=0?clean(row[firstCol]):'';
      const last=lastCol>=0?clean(row[lastCol]):'';
      const hasName=Boolean(first||last);
      const name=hasName?[last,first].filter(Boolean).join(', '):`Learner ${learners.length+1}`;
      if (!hasName) nameless++;
      // A repeated StudentID=0 is a provider placeholder, not a roster ID.
      const rawStudent=studentCol>=0?clean(row[studentCol]):'';
      const rawCustom=customCol>=0?clean(row[customCol]):'';
      const usable=(s)=>s && s!=='0' ? s : '';
      const roster=usable(rawCustom)||usable(rawStudent);
      if (!roster) anonymousRoster++;
      else if (seenRoster.has(roster)) warnings.push(`Repeated roster number detected in row ${ri+1}; verify ${JSON.stringify(roster)}.`);
      if (roster) seenRoster.add(roster);
      const rawEarned=earnedCol>=0?clean(row[earnedCol]):'';
      const reportedEarned=rawEarned!==''?Number(rawEarned):NaN;
      const sourceItemPoints = blocks.map(b=>clean(row[b.points])!==''?Number(row[b.points]):NaN);
      if (Number.isFinite(reportedEarned) && sourceItemPoints.every(Number.isFinite) &&
          Math.abs(sourceItemPoints.reduce((a,b)=>a+b,0)-reportedEarned)>1e-8) sourceScoreDiff++;
      learners.push({id:`learner-${ri+1}`,roster,name,answers,sourceRow:ri+1,section:clean(row[sectionCol]),
        nameMissing:!hasName, reportedEarned:Number.isFinite(reportedEarned)?reportedEarned:null,
        reportedEarnedRaw:rawEarned,
        sourceItemPoints:sourceItemPoints.map(v=>Number.isFinite(v)?v:null),
        sourceItemPointsRaw:blocks.map(b=>clean(row[b.points])),
        sourceMarks:blocks.map(b=>clean(row[b.mark])),
        sourceKeys:blocks.map(b=>clean(row[b.key]))});
    }
    if (!learners.length) throw new Error('No learner-response rows were found in this ZipGrade CSV.');
    const key=allKeys.map((ks,j)=>{
      if (ks.size===1) {
        const parsed=keyToken([...ks][0]);
        if (parsed && parsed.length) return parsed;
      }
      if (ks.size>1) warnings.push(`Q${j+1}: conflicting PriKey values between learner rows; verify the key manually.`);
      else warnings.push(`Q${j+1}: answer key missing or unrecognized in PriKey${j+1}.`);
      return [];
    });
    if (nameless) warnings.push(`${nameless} learner record(s) have no FirstName/LastName. Temporary row labels are shown; no names were inferred.`);
    if (anonymousRoster) warnings.push(`${anonymousRoster} learner record(s) have no usable roster number (StudentID=0 is treated as missing).`);
    if (multi) warnings.push(`${multi} multiple-mark response(s) (such as AB or BC) are preserved and scored as incorrect for single-choice questions. Inspect if needed.`);
    if (invalid) warnings.push(`${invalid} unrecognized response(s) must be corrected before analysis.`);
    if (blank) warnings.push(`${blank} blank response(s) are scored as incorrect.`);
    if (sourceScoreDiff) warnings.push(`${sourceScoreDiff} source score(s) differ from the sum of ZipGrade Points columns; review the export.`);
    if (skipped) warnings.push(`${skipped} empty/non-learner row(s) skipped.`);
    warnings.push('ZipGrade Points columns contain earned points, not maximum item weights. Source scores are retained. The initial 1-point weights are provisional: review item weights (including zero-point exclusions), accepted answers and scoring modes, then confirm intentional rescoring before analysis. Partial-credit rules cannot be recovered from earned points alone.');
    return {format:'itembloom-normalized-responses',schemaVersion:1,
      provider:'ZipGrade',sourceSchema:'ZipGrade Full Data (Stu/PriKey/Points/Mark)',
      sourceScoring:{earnedPointsColumns:blocks.map(b=>headers[b.points]),maximumItemPoints:null},
      filename:String(filename||''),itemCount:blocks.length,examineeCount:learners.length,
      headers:blocks.map((_,i)=>`Q${i+1}`),answerKey:key,keyConflicts:allKeys.flatMap((ks,i)=>ks.size>1?[i]:[]),points:Array(blocks.length).fill(1),
      learners,invalidCells:invalid,blankCells:blank,multiMarkCells:multi,
      missingNameCount:nameless,warnings};
  }
  function identify(rows, filename) {
    const beginning = rows.slice(0, 8).map(x => x.join(' ')).join(' ').toLowerCase();
    const name = String(filename || '').toLowerCase();
    if (zipGradeFullColumns(rows[0])) return 'ZipGrade';
    if (name.includes('zipgrade') || beginning.includes('zipgrade')) return 'ZipGrade';
    if (name.includes('evalbee') || beginning.includes('evalbee')) return 'EvalBee';
    return 'Generic CSV';
  }
  function pickHeader(rows) {
    const candidates = rows.slice(0, Math.min(rows.length, 12)).map((row,i) => {
      const nums = row.map((x,j)=>({number:questionNumber(x),col:j})).filter(x=>x.number != null);
      const uniq = [...new Set(nums.map(x=>x.number))];
      const nonempty = row.filter(x=>clean(x)).length;
      const named = row.some(x=>/\b(?:name|first|last|student|learner|roster|roll)\b/.test(norm(x)));
      const explicit = row.filter(x=>/^(?:q|question|item|response|answer|choice|option)\s*0*\d+/i.test(clean(x))).length;
      const bareHeader=row.filter(x=>clean(x)).every(x=>/^\d+$/.test(clean(x))&&questionNumber(x)!=null);
      const plausible=nums.length>0&&(explicit>0||named||bareHeader);
      return {index:i,nums,uniq,plausible,score:plausible?uniq.length * 10 + explicit*25 + (named?50:0) + (nonempty>=3?1:0):-1};
    });
    const best = candidates.sort((a,b)=>b.score-a.score)[0];
    if (!best || !best.plausible || best.uniq.length < 1) throw new Error('Question columns were not recognized. Export the full results CSV with individual responses (Q1, Q2, …), not the summary-only CSV.');
    return best.index;
  }
  // Many provider exports contain supplementary columns for a question (such as
  // Q1 Score, Q1 Options, Q1 Response). Only one column is the learner response.
  // Identify that column from the header AND the observed cell values. Never
  // treat a duplicate question number alone as proof that the CSV is malformed.
  function selectResponseColumns(rows, headerIndex, headers) {
    const groups = new Map();
    const warnings = [];
    const namedQuestionExists = headers.some(h => questionNumber(h) != null && !/^\s*0*\d+\s*$/.test(clean(h)));
    const sampleRows = rows.slice(headerIndex + 1, headerIndex + 51).filter(row =>
      !row.some((x, j) => questionNumber(headers[j]) === null && /^(?:answer\s*key|correct\s*answers?|key|total|average)$/i.test(clean(x)))
    );
    headers.forEach((raw, col) => {
      const n = questionNumber(raw);
      if (n === null) return;
      // Purely numeric headers can be ordinary CSV metadata. Prefer an explicit
      // Q#/Question# set whenever both syntaxes are present.
      if (namedQuestionExists && /^\s*0*\d+\s*$/.test(clean(raw))) return;
      const values = sampleRows.map(row => clean(row[col])).filter(Boolean);
      const nValues = values.length || 1;
      const letterResponses = values.filter(v => /^(?:[A-J]|T|F|TRUE|FALSE)$/i.test(v)).length;
      const binaryScores = values.filter(v => /^(?:0|1|TRUE|FALSE)$/i.test(v)).length;
      const invalidValues = values.filter(v => !responseToken(v).valid).length;
      const normalized = norm(raw);
      let priority = 0;
      if (/\b(?:response|selected|selection|marked)\b/.test(normalized)) priority += 35;
      else if (/\b(?:answer|choice)\b/.test(normalized)) priority += 20;
      else if (/\boptions?\b/.test(normalized)) priority += 4;
      if (/^(?:q|question|item)\s*0*\d+$/.test(normalized)) priority += 20;
      if (values.length) {
        priority += Math.round(letterResponses / nValues * 40);
        priority -= Math.round(binaryScores / nValues * 30);
        priority -= Math.round(invalidValues / nValues * 35);
      } else priority -= 20;
      const candidate = {col, raw:clean(raw), values, priority,
        letterRatio:letterResponses/nValues, binaryRatio:binaryScores/nValues,
        distinct:new Set(values.map(v => v.toUpperCase())).size};
      if (!groups.has(n)) groups.set(n, []);
      groups.get(n).push(candidate);
    });
    const numberCols = new Map();
    for (const [n, all] of groups) {
      if (all.length === 1) {numberCols.set(n, all[0].col);continue;}
      const labels = all.map(c=>`column ${c.col+1} (${JSON.stringify(c.raw)})`).join(', ');
      // Identical header labels may also occur in valid provider exports, e.g.
      // Q1 scored 0/1 alongside another Q1 containing the selected A-E answer.
      const repeated = new Set(all.map(c=>norm(c.raw))).size !== all.length;
      const ranked = [...all].sort((a,b) => b.priority-a.priority || a.col-b.col);
      const best = ranked[0], next = ranked[1];
      const matches = a => a.values.length === best.values.length && a.values.every((v,i)=>v === best.values[i]);
      const identical = ranked.slice(1).every(matches);
      // Identical response data across duplicate differently named columns is
      // redundant, not a conflict. Prefer the most explicit response label.
      const sufficientDifference = best.priority-next.priority >= 20 && best.letterRatio >= .5 &&
        (next.letterRatio < .5 || next.binaryRatio >= .8 || next.priority <= best.priority-35);
      if (!identical && !sufficientDifference) {
        throw new Error(`${repeated?'Duplicate question':'Ambiguous'} Q${n} columns: ${labels}. ItemBloom cannot safely determine which contains learner-selected answers. Please supply a sample of the CSV header (without learner names) to update this adapter.`);
      }
      numberCols.set(n, best.col);
      warnings.push(`Q${n}: used ${JSON.stringify(best.raw)} (column ${best.col+1}); ignored supplementary columns: ${ranked.slice(1).map(c=>JSON.stringify(c.raw)).join(', ')}.`);
    }
    return {numberCols, warnings};
  }
  const KEY_ROW_LABEL = /^(?:answer\s*keys?|answerkey|official\s*(?:answers?|keys?)|correct\s*(?:answers?|choices?|keys?)|correctanswer(?:s)?|right\s*answers?|key\s*answers?|keys?)\s*:?$/i;
  // A row label must lead the metadata and have no separate learner identity.
  // A section/comment containing "Total" or "Key" is not a summary/key row.
  function labeledNonLearner(row, headers, qCols, label) {
    const metadata=headers.map((_,i)=>i).filter(i=>!qCols.includes(i)&&clean(row[i]));
    const first=metadata[0];
    if(first===undefined||!label.test(clean(row[first])))return false;
    return !metadata.some(i=>i!==first &&
      (ID_HEADER.test(norm(headers[i]))||/^(?:(?:first|given|last|family|full|student|learner) ?name|forename|surname|name|student|learner)$/.test(norm(headers[i]))));
  }
  function csvRowKind(row,headers,qCols){if(!row.some(v=>clean(v)))return 'empty';if(labeledNonLearner(row,headers,qCols,KEY_ROW_LABEL))return 'key';if(labeledNonLearner(row,headers,qCols,/^(?:grand\s+total|totals?|averages?|mean)\s*:?$/i))return 'summary';return 'learner';}
  function extractOfficialKeys(rows, headers, qCols, headerIndex, itemCount) {
    const keyRows=new Set(), keyWarnings=[], candidates=[], conflicts=new Set();
    for(let ri=headerIndex+1;ri<rows.length;ri++) {
      const row=rows[ri];
      if(!labeledNonLearner(row,headers,qCols,KEY_ROW_LABEL)) continue;
      keyRows.add(ri);
      const values=qCols.map(col=>keyToken(row[col]));
      candidates.push({label:`answer-key row ${ri+1}`,values,valid:values.filter(v=>v&&v.length).length});
    }
    // Exports may provide separate official-key columns alongside Qn response
    // columns (e.g. Correct1, Key_Q2, Q3_AnswerKey).
    const byNumber=new Map();
    headers.forEach((h,i)=>{
      const normed=norm(h);
      let m=normed.match(/^(?:answer\s*key|answerkey|correct(?:\s*answer)?|official\s*key|key)\s*(?:q|question|item)?\s*0*(\d+)$/);
      if(!m) m=normed.match(/^(?:q|question|item)\s*0*(\d+)\s*(?:answer\s*key|answerkey|correct(?:\s*answer)?|official\s*key|key)$/);
      if(m && Number(m[1])>=1 && Number(m[1])<=itemCount) {
        if(!byNumber.has(Number(m[1]))) byNumber.set(Number(m[1]),[]);
        byNumber.get(Number(m[1])).push(i);
      }
    });
    if(byNumber.size){
      const values=Array.from({length:itemCount},()=>[]);
      for(let q=1;q<=itemCount;q++) {
        const cols=byNumber.get(q)||[];
        const seen=new Map();
        for(let ri=headerIndex+1;ri<rows.length;ri++) {
          if(keyRows.has(ri))continue;
          for(const col of cols) {
            const raw=clean(rows[ri][col]);if(!raw)continue;
            const tokens=keyToken(raw);
            if(tokens?.length) seen.set(tokens.join('|'),tokens);
          }
        }
        if(seen.size===1) values[q-1]=[...seen.values()][0];
        else if(seen.size>1){conflicts.add(q-1);keyWarnings.push(`Q${q}: conflicting official-key columns; verify its key.`);}
      }
      candidates.push({label:'official-key columns',values,valid:values.filter(v=>v.length).length});
    }
    // Some exports carry the complete official key in one dedicated metadata
    // column. Accept it only when its token count exactly matches itemCount;
    // never derive or guess keys from learner answer frequencies.
    const compactCols=headers.map((h,i)=>({h:norm(h),i})).filter(x=>!qCols.includes(x.i)&&/^(?:answer key|answerkey|official key|correct answers?|correct answer key)$/.test(x.h));
    for(const col of compactCols){
      const found=new Map();
      for(let ri=headerIndex+1;ri<rows.length;ri++){
        if(keyRows.has(ri))continue;
        const raw=clean(rows[ri][col.i]);if(!raw)continue;
        let seq=raw.split(/[\s,;|]+/).filter(Boolean);
        if(seq.length===1&&/^[A-J]{3,}$/.test(seq[0])&&seq[0].length===itemCount)seq=[...seq[0]];
        if(seq.length!==itemCount)continue;
        const parsed=seq.map(keyToken);
        if(parsed.every(x=>x?.length))found.set(JSON.stringify(parsed),parsed);
      }
      if(found.size===1){
        const values=[...found.values()][0];
        candidates.push({label:`compact official key column ${col.i+1}`,values,valid:itemCount});
      }else if(found.size>1){const variants=[...found.values()];for(let j=0;j<itemCount;j++)if(new Set(variants.map(k=>[...k[j]].sort().join('|'))).size>1)conflicts.add(j);keyWarnings.push('Competing complete answer keys were found in a compact-key column; verify manually.');}
    }
    const best=[...candidates].sort((a,b)=>b.valid-a.valid)[0];
    const key=best?best.values.map(v=>v||[]):Array.from({length:itemCount},()=>[]);
    if(!best) keyWarnings.push('No explicit official answer key was found. Import the key or enter it in the Answer Key Editor; learner answers are never used to guess keys.');
    else {
      keyWarnings.push(`Extracted ${best.valid}/${itemCount} official answers from ${best.label}.`);
      if(best.valid<itemCount) keyWarnings.push(`${itemCount-best.valid} official key(s) are blank or invalid; complete them in the Answer Key Editor.`);
      for(const c of candidates.filter(c=>c!==best)) for(let j=0;j<itemCount;j++) {
        if(c.values[j]?.length&&key[j]?.length&&[...c.values[j]].sort().join('|')!==[...key[j]].sort().join('|')){
          keyWarnings.push(`Q${j+1}: competing key sources disagree (${best.label} vs ${c.label}); verify manually.`);
          conflicts.add(j);key[j]=[];
        }
      }
    }
    for(const j of conflicts)key[j]=[];
    return {key,keyRows,keyWarnings,keyConflicts:[...conflicts]};
  }
  function extract(text, filename) {
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) throw new Error('CSV is too large (15 MB maximum).');
    const parsed = parseCSV(text);
    return extractRows(parsed.rows,filename);
  }
  function extractRows(rows,filename) {
    if (!Array.isArray(rows)||rows.length<2) throw new Error('Results require a header and learner rows.');
    if (rows.some(r=>r.length>MAX_COLUMNS) || rows.length>MAX_ROWS) throw new Error('Worksheet exceeds import limits.');
    // The real ZipGrade export has one header row followed by numeric PointsN
    // columns. Picking the header by numeric-cell frequency mistakenly selects
    // a student data row and produces dozens of bogus duplicate Q1 columns.
    const zipIndex = rows.slice(0,Math.min(rows.length,12)).findIndex(r=>zipGradeFullColumns(r));
    if (zipIndex>=0) return extractZipGradeFull(rows,filename,zipIndex,zipGradeFullColumns(rows[zipIndex]));
    const provider = identify(rows, filename);
    const headerIndex = pickHeader(rows);
    const headers = rows[headerIndex];
    const selection = selectResponseColumns(rows, headerIndex, headers);
    const numberCols = selection.numberCols;
    const sorted = [...numberCols.keys()].sort((a,b)=>a-b);
    if (sorted[0] !== 1 || sorted.some((n,i)=>n!==i+1)) throw new Error('Question columns are not a complete sequence starting at Q1. Check missing or shifted columns.');
    const itemCount = sorted.length;
    const qCols = sorted.map(n=>numberCols.get(n));
    const normalizedHeaders = headers.map(norm);
    const headerIndexOf = (re) => normalizedHeaders.findIndex(x=>re.test(x));
    let firstCol = headerIndexOf(/^(?:first|given|forename)(?: name)?$/),
        lastCol = headerIndexOf(/^(?:last|family|surname)(?: name)?$/),
        nameCol = headerIndexOf(/^(?:name|full name|student name|learner name|student|learner)$/);
    if (firstCol<0 && lastCol<0 && nameCol<0 && provider==='ZipGrade' && headers.length>3 && !qCols.includes(2) && !qCols.includes(3)) { firstCol=2; lastCol=3; }
    if (firstCol<0 && lastCol<0 && nameCol<0 && provider==='EvalBee' && headers.length>3 && !qCols.includes(3)) nameCol=3;
    // Learner names and roster numbers are optional in real ZipGrade/EvalBee exports.
    // Never discard a valid response row merely because identifying fields are blank.
    const idCol = normalizedHeaders.findIndex(x => ID_HEADER.test(x));
    const sectionCol = normalizedHeaders.findIndex(h=>/^(section|class|quizclass)$/i.test(h));
    const warnings = [...selection.warnings];
    const {key,keyRows,keyWarnings,keyConflicts} = extractOfficialKeys(rows,headers,qCols,headerIndex,itemCount);
    warnings.push(...keyWarnings);
    const learners = [];
    let invalid=0,blank=0, skipped=0, nameless=0, noRoster=0, multiple=0;
    for (let ri=headerIndex+1;ri<rows.length;ri++) {
      const row=rows[ri];
      if (keyRows.has(ri)) continue;
      if (labeledNonLearner(row,headers,qCols,/^(?:grand\s+total|totals?|averages?|mean)\s*:?$/i)) { skipped++; continue; }
      const first=firstCol>=0?clean(row[firstCol]):'', last=lastCol>=0?clean(row[lastCol]):'';
      const actualName = nameCol>=0?clean(row[nameCol]):[last,first].filter(Boolean).join(', ');
      const answers = qCols.map(col=>responseToken(row[col]));
      if (!row.some(v=>clean(v))) {skipped++;continue;}
      const name = actualName || `Learner ${learners.length+1}`;
      if(!actualName) nameless++;
      const rawId = idCol>=0?clean(row[idCol]):'';
      const ident = rawId==='0'? '' : rawId;
      if(!ident) noRoster++;
      answers.forEach(a=>{if (!a.valid) invalid++; else if (!a.value) blank++; else if (a.multiple) multiple++;});
      learners.push({ id: `learner-${ri+1}`, roster:ident, section:clean(row[sectionCol]), name, nameMissing:!actualName, answers: answers.map(a=>a.value), sourceRow:ri+1 });
    }
    if (!learners.length) throw new Error('No learner-response rows were found.');
    if (nameless) warnings.push(`${nameless} learner record(s) have no name. Temporary Learner labels were assigned.`);
    if (noRoster) warnings.push(`${noRoster} learner record(s) have no usable roster number; '0' is treated as a placeholder.`);
    if (multiple) warnings.push(`${multiple} multiple-marked response(s) were preserved; they earn credit only under 'All required' with an exact match.`);
    if (invalid) warnings.push(`${invalid} unrecognized answer cell(s). Check these values before analyzing.`);
    if (blank) warnings.push(`${blank} blank learner response(s); blanks are scored as incorrect by default.`);
    const uniqueId = new Set(), duplicateId=[];
    learners.forEach(x=>{ if (x.roster) {if (uniqueId.has(x.roster)) duplicateId.push(x.roster); uniqueId.add(x.roster);} });
    if (duplicateId.length) warnings.push(`Duplicate roster numbers detected: ${[...new Set(duplicateId)].slice(0,5).join(', ')}. Check before proceeding.`);
    const names = learners.map(x=>x.name.toLowerCase());
    const named = learners.filter(x=>!x.nameMissing).map(x=>x.name.toLowerCase());
    if (new Set(named).size < named.length) warnings.push('Repeated actual learner names were found; distinguish using roster numbers where available.');
    if (skipped) warnings.push(`${skipped} non-learner or incomplete row(s) were skipped.`);
    return {format:'itembloom-normalized-responses',schemaVersion:1,provider,filename:String(filename||''),itemCount,examineeCount:learners.length,headers:sorted.map(n=>`Q${n}`),answerKey:key,points:Array(itemCount).fill(1),learners,invalidCells:invalid,blankCells:blank,multiMarkCells:multiple,missingNameCount:nameless,keyConflicts,warnings};
  }
  // A correct answer can mean ONE of the accepted choices, or the COMPLETE
  // multiple-select key. All-required receives all points only for an exact set
  // match: neither missing nor additional selected options are accepted.
  function correctAnswer(response, accepted, mode) {
    const a = responseToken(response);
    if (!a.valid || !a.value) return false;
    const tokens = [...new Set(accepted)].sort();
    if (mode === 'all') {
      const selected = a.multiple ? [...a.value] : [a.value];
      return selected.length===tokens.length && selected.every(v=>tokens.includes(v));
    }
    return !a.multiple && tokens.includes(a.value);
  }
  // IB-STAT-001: versioned classroom assessment framework, approved 2026-12-03.
  const methodology=Object.freeze({
    version:'1.3.0',difficulty:'Whole-class proportion correct',discrimination:'Signed upper-minus-lower correct proportion',group:'Kelley (1939); fractional boundary ties are an ItemBloom convention',
    distractor:'5% review guideline; signed upper-minus-lower option discrimination',
    reliability:'UT Austin classroom assessment interpretation; unweighted dichotomous KR-20',
    proficiency:'2026–2027 Item Analysis System (adapted learner proficiency)',mastery:'2026–2027 Item Analysis System (class competency mastery)',
    variance:'Population (N)',rounding:'Unrounded classification; display rounding only',
    references:Object.freeze(['https://cran.r-project.org/web/packages/mcqAnalysis/refman/mcqAnalysis.html','https://testingservices.utexas.edu/scanning/interpreting-test-results','https://doi.org/10.1007/s40037-015-0212-x'])
  });
  const bands=Object.freeze({
    difficulty:Object.freeze([[0.09,'Very Difficult'],[0.24,'Difficult'],[0.75,'Average'],[0.90,'Easy'],[1,'Very Easy']].map(Object.freeze)),
    proficiency:Object.freeze([[90,'Advanced'],[85,'Proficient'],[80,'Approaching Proficiency'],[75,'Developing'],[0,'Below Basic']].map(Object.freeze)),
    mastery:Object.freeze([[90,'Highly Mastered'],[75,'Mastered'],[50,'Nearly Mastered'],[35,'Moving Towards Mastery'],[0,'Least Mastered']].map(Object.freeze))
  });
  const classifyDifficulty=(p,profile)=>profiles.band(p,profile,'difficulty');
  const classifyDiscrimination=(d,profile)=>profiles.band(d,profile,'discrimination');
  const classifyReliability=r=>r==null?null:r>=.9?'Excellent':r>=.8?'Very good':r>=.7?'Good':r>=.6?'Somewhat low':r>.5?'Revision indicated':'Questionable';
  const classifyPercent=(v,kind,profile)=>profiles.band(v,profile,kind);
  function requireStat(ok,msg){if(!ok)throw new Error(msg);}
  function population(parsed,individual){
    requireStat(parsed&&Number.isSafeInteger(parsed.itemCount)&&parsed.itemCount>=1&&parsed.itemCount<=500,'Invalid item count.');
    requireStat(Number.isSafeInteger(parsed.examineeCount)&&parsed.examineeCount>0&&parsed.examineeCount<=MAX_ROWS,'Invalid examinee count.');
    if(individual)requireStat(Array.isArray(parsed.learners)&&parsed.learners.length===parsed.examineeCount,'Examinee count does not match learner records.');
    return [parsed.itemCount,parsed.examineeCount];
  }
  // Convert decimal weights to a common integer unit before summing/ranking.
  // Refuse unsupported precision or overflow, never silently round a saved weight.
  function pointUnits(points,k){
    requireStat(Array.isArray(points)&&points.length===k,'Invalid item point values.');
    const parts=Array.from(points,v=>{
      requireStat((typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0,'Invalid item point values.');
      const s=String(Number(v)),m=s.match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
      requireStat(m,'Invalid decimal weight.');
      const frac=m[2]||'',exp=Number(m[3]||0)-frac.length;
      return {digits:BigInt(m[1]+frac),exp};
    });
    const precision=Math.max(0,...parts.map(p=>-p.exp));
    requireStat(precision<=12,'Item weights must have at most 12 decimal places.');
    const exact=parts.map(p=>p.digits*10n**BigInt(precision+p.exp)),sum=exact.reduce((a,b)=>a+b,0n);
    requireStat(sum>0n&&sum<=BigInt(Number.MAX_SAFE_INTEGER),'Total item points are zero or exceed safe numerical precision.');
    return {units:exact.map(Number),max:Number(sum),scale:10**precision};
  }
  function validateSettings(threshold,groupPercent){
    requireStat(Number.isFinite(threshold)&&threshold>=0&&threshold<=100,'Criterion threshold must be between 0 and 100%.');
    requireStat(Number.isFinite(groupPercent)&&groupPercent>=1&&groupPercent<=50,'Upper/lower group percentage must be between 1% and 50%.');
  }
  function validateRules(key,modes,choiceCounts,k,units){
    requireStat(Array.isArray(key)&&key.length===k,'Answer key does not match item count.');
    const m=modes??Array(k).fill('any'),c=choiceCounts??Array(k).fill(10);
    requireStat(Array.isArray(m)&&m.length===k&&Array.from(m).every(x=>['any','all'].includes(x)),'Invalid multiple-answer scoring mode.');
    requireStat(Array.isArray(c)&&c.length===k&&Array.from(c).every(x=>Number.isInteger(x)&&x>=2&&x<=10),'Invalid number of choices.');
    const keys=Array.from(key,(arr,j)=>{
      requireStat(Array.isArray(arr)&&(!units[j]||arr.length>0)&&arr.length<=10,'Invalid or missing key for item '+(j+1)+'.');
      const values=Array.from(arr,x=>{requireStat(typeof x==='string'||typeof x==='number','Invalid key token type.');const t=responseToken(x);requireStat(t.valid&&t.value&&!t.multiple,'Invalid key token for item '+(j+1)+'.');return t.value;});
      requireStat(new Set(values).size===values.length,'Duplicate key token for item '+(j+1)+'.');
      return values;
    });
    return {keys,m,c};
  }
  function optionDomain(tokens,count,j){
    const numeric=tokens.some(t=>/^\d+$/.test(t)),tf=tokens.includes('T');
    requireStat(!(numeric&&tokens.some(t=>!/^\d+$/.test(t))),'Mixed numeric and letter responses for item '+(j+1)+'.');
    const options=numeric?Array.from({length:count},(_,i)=>String(i+(tokens.includes('0')?0:1))):tf?['T','F']:Array.from({length:count},(_,i)=>String.fromCharCode(65+i));
    const set=new Set(options);
    for(const token of tokens)requireStat((/^[A-J]{2,10}$/.test(token)?[...token]:[token]).every(x=>set.has(x)),'Response or key exceeds configured options for item '+(j+1)+'.');
    return options;
  }
  // Exact decimal threshold comparison; never use rounded presentation percentages.
  function percentageAtLeast(numerator,denominator,threshold){
    const m=String(threshold).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
    requireStat(m,'Invalid percentage threshold.');
    const frac=m[2]||'',exp=Number(m[3]||0)-frac.length,digits=BigInt(m[1]+frac);
    return exp>=0?100n*numerator>=denominator*digits*10n**BigInt(exp):100n*numerator*10n**BigInt(-exp)>=denominator*digits;
  }
  function ratioBand(numerator,denominator,kind,profile){const cutoffs=profiles.thresholds(profile,kind);return profiles.labels(profile,kind)[cutoffs.filter(min=>percentageAtLeast(numerator,denominator,min)).length];}
  const ratioPercent=(num,den)=>Number(num*100n)/Number(den);
  function describe(values){
    const n=values.length,origin=values[0],offset=values.reduce((a,b)=>a+(b-origin)/n,0),mean=origin+offset;
    const variance=values.reduce((s,v)=>s+((v-origin)-offset)**2/n,0);
    const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(n/2);
    return {mean,variance,sd:Math.sqrt(variance),median:n%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,lowest:sorted[0],highest:sorted[n-1],range:sorted[n-1]-sorted[0]};
  }
  // Integer group weights with a common denominator per tail; no order-based tie breaking.
  function groupWeights(totals,percent,override=null){
    const n=totals.length,nominal=n>=2?Math.max(1,Math.min(Math.floor(n/2),Math.round(n*percent/100))):0;requireStat(override==null||Number.isSafeInteger(override)&&override>=1&&override<=Math.floor(n/2),'Adjusted group size must be 1 to half the selected examinee count. Change it in Settings.');const g=override??nominal;
    const sorted=[...totals].sort((a,b)=>b-a),zeros=()=>Array(n).fill(0);
    if(!g||sorted[0]===sorted[n-1])return {g,available:false,ties:!!g,u:zeros(),l:zeros(),ud:1,ld:1};
    function tail(bound,upper){
      const strict=v=>upper?v>bound:v<bound;
      let above=0,tied=0;for(const v of totals){if(strict(v))above++;else if(v===bound)tied++;}
      const needed=g-above;
      return {weights:totals.map(v=>strict(v)?tied:v===bound?needed:0),den:tied,tie:needed<tied};
    }
    const u=tail(sorted[g-1],true),l=tail(sorted[n-g],false);
    return {g,available:true,ties:u.tie||l.tie,u:u.weights,l:l.weights,ud:u.den,ld:l.den};
  }
  const difference=(u,l,g)=>(u*g.ld-l*g.ud)/(g.ud*g.ld*g.g);
  function tally(){return {count:0,u:0,l:0};}
  function add(t,g,i){t.count++;t.u+=g.u[i];t.l+=g.l[i];}
  function optionResult(option,t,n,g,key){
    const accepted=key.includes(option),frequency=t.count/n*100;
    const d=g?.available?difference(t.u,t.l,g):null;
    const flags=[];
    if(!accepted){if(t.count===0)flags.push('Unselected');else if(t.count/n<.05)flags.push('Below 5%');if(d!==null&&t.count>0&&d>=0)flags.push(d===0?'No differentiation':'Positive option discrimination');}
    return {option,count:t.count,frequency,accepted,upperCount:g?.available?t.u/g.ud:null,lowerCount:g?.available?t.l/g.ld:null,
      upperFrequency:g?.available?t.u/(g.ud*g.g)*100:null,lowerFrequency:g?.available?t.l/(g.ld*g.g)*100:null,d,flags};
  }
  function evaluate(item,n,profile){
    const flags=[];
    if(item.p===null)flags.push('Zero-weight item excluded from scored analysis');
    if(item.d!==null&&item.d<0)flags.push('Negative discrimination — priority investigation');
    else if(item.d!==null&&(profiles.decision(item.d,profile)==='Reject'||[profiles.DEFAULT,profiles.BEA].includes(profile.preset)&&item.d<.2))flags.push('Poor discrimination');
    else if(item.d!==null&&['Revise','Improve'].includes(profiles.decision(item.d,profile)))flags.push(item.discrimination+' discrimination');
    else if(item.d!==null&&profile.preset===profiles.LEGACY&&item.d<.2)flags.push('Poor discrimination');
    else if(item.d!==null&&profile.preset===profiles.LEGACY&&item.d<.3)flags.push('Marginal discrimination');
    if(item.d===null&&item.p!==null)flags.push('Discrimination unavailable');
    if(n<10)flags.push('Small sample — interpret cautiously');
    if(profile.preset===profiles.DEFAULT&&item.pointBiserial!=null&&item.pointBiserial<0)flags.push('Negative corrected point-biserial — investigate');
    if(item.difficulty==='Very Difficult'||item.difficulty==='Very Easy'||profile.preset===profiles.DEFAULT&&(item.p===0||item.p===1))flags.push('Extreme difficulty — review instructional purpose');
    if(item.options.some(o=>!o.accepted&&o.flags.length))flags.push('Review distractors');
    let action='Retain';
    if(item.p===null||item.d!==null&&item.d<0)action='Review';
    else if(item.d===null)action=flags.some(f=>f.startsWith('Extreme')||f==='Review distractors')?'Review':'More data needed';
    else if(n<10)action='Review';
    else if(item.d<.2)action='Revise';
    else if(item.d<.3||flags.some(f=>f.startsWith('Extreme')||f==='Review distractors'))action='Review';
    const indexDecision=profile.preset===profiles.DEFAULT?profiles.matrixDecision(item.difficulty,item.d):profiles.decision(item.d,profile);if(indexDecision!==null)action=indexDecision;
    if(profile.preset===profiles.DEFAULT&&item.p!==null){if(item.pointBiserial!=null&&item.pointBiserial<0)action='Review';else if(item.d===null)action='More data needed';else if(item.d<0||n<10)action='Review';}
    if(profile.preset===profiles.DEFAULT&&indexDecision&&action!==indexDecision)flags.push('Matrix recommendation: '+indexDecision+'; safeguard requires review');
    return {...item,flags,action,indexDecision,reason:flags.length?flags.join('; ')+'. Teacher review required.':'Statistical indicators are favorable; verify content and instructional alignment.'};
  }
  function itemBase(j,correct,n,eligible,d,options,choices,extra,profile){
    const p=eligible?correct/n:null,dl=eligible&&profile.preset!==profiles.LEGACY?profiles.labels(profile,'difficulty')[profiles.thresholds(profile,'difficulty').filter(min=>percentageAtLeast(BigInt(correct),BigInt(n),min)).length]:classifyDifficulty(p,profile);
    return evaluate({item:j+1,p,d:eligible?d:null,correct:eligible?correct:0,choices,options,difficulty:dl,discrimination:classifyDiscrimination(eligible?d:null,profile),beaDiscriminationBand:eligible?profiles.beaDiBand(d):null,beaDifficultyBand:eligible?profiles.beaDifficultyBand(p):null,pointBiserial:null,...extra},n,profile);
  }
  // Old workspaces use the original profile. New workspaces explicitly select a learner scale.
  function learnerBands(scale='profile',profile){
    if(scale==='gadget')return {title:'DepEd Order No. 31, s. 2012 and DepEd Order No. 73, s. 2012',shortTitle:'DO 31 & 73, s. 2012',cuts:[75,80,85,90],labels:['Beginning','Developing','Approaching Proficiency','Proficient','Advanced']};
    requireStat(scale==='bea'||scale==='profile','Unknown learner scale.');
    const p=scale==='bea'?{preset:'deped-bea'}:profile;
    return {title:scale==='bea'?'DepEd BEA · DepEd Order No. 024, s. 2022, Table 11':'Statistical preset',shortTitle:scale==='bea'?'BEA · DO 024, s. 2022':'Statistical preset',cuts:profiles.thresholds(p,'proficiency'),labels:profiles.labels(p,'proficiency')};
  }
  // Apply each selected scale to the same exact scores and class mean.
  function proficiencyViews(scale,profile,sum,maximum,n,totals){
    return (scale==='both'?['gadget','bea']:[scale||'profile']).map(method=>{
      const band=learnerBands(method,profile);
      const level=(earned,possible)=>band.labels[band.cuts.filter(c=>percentageAtLeast(earned,possible,c)).length];
      const result={method,band,classLevel:level(sum,maximum*BigInt(n))};
      if(totals){
        result.levels=totals.map(v=>level(BigInt(v),maximum));
        result.counts=Object.fromEntries(band.labels.slice().reverse().map(label=>[label,0]));
        for(const label of result.levels)result.counts[label]++;
      }
      return result;
    });
  }
  function score(parsed,key,points,passThreshold,modes,choiceCounts,groupPercent=27,options={}){
    const profile=profiles.normalize(options.profile),groupSizeOverride=options.groupSizeOverride??null;
    const [k,n]=population(parsed,true);
    validateSettings(passThreshold,groupPercent);
    const w=pointUnits(points,k),{keys,m,c}=validateRules(key,modes,choiceCounts,k,w.units);
    requireStat(!parsed.invalidCells,'Unrecognized answer values must be corrected before analyzing.');
    const rows=Array.from(parsed.learners,(l,i)=>{
      requireStat(l&&Array.isArray(l.answers)&&l.answers.length===k,'Incomplete or excess responses for learner '+(i+1)+'.');
      return Array.from(l.answers,(ans,j)=>{requireStat(typeof ans==='string'||typeof ans==='number','Missing or invalid response cell for learner '+(i+1)+', item '+(j+1)+'. Use an explicit blank.');const t=responseToken(ans);requireStat(t.valid,'Invalid response for learner '+(i+1)+', item '+(j+1)+'.');return t.value;});
    });
    const domains=Array.from({length:k},(_,j)=>optionDomain([...keys[j],...new Set(rows.map(r=>r[j]).filter(Boolean))],c[j],j));
    const totalsUnits=Array(n).fill(0),binaryTotals=Array(n).fill(0);
    // Compact binary matrix, no mutation of source rows or key.
    const credit=rows.map((row,i)=>Uint8Array.from(row,(ans,j)=>{
      const correct=!!w.units[j]&&correctAnswer(ans,keys[j],m[j]);
      if(correct){totalsUnits[i]+=w.units[j];binaryTotals[i]++;}
      return Number(correct);
    }));
    const groups=groupWeights(totalsUnits,groupPercent,groupSizeOverride);
    const corrected=profile.preset===profiles.DEFAULT;
    const binarySumAll=binaryTotals.reduce((sum,x)=>sum+x,0),binarySqAll=binaryTotals.reduce((sum,x)=>sum+x*x,0);
    const perItem=Array.from({length:k},(_,j)=>{
      const ct=tally(),byOption=new Map(domains[j].map(o=>[o,tally()])),combos=new Map();
      let blanks=0,multiple=0,correctTotal=0;
      for(let i=0;i<n;i++){
        if(credit[i][j]){add(ct,groups,i);if(corrected)correctTotal+=binaryTotals[i];}
        const ans=rows[i][j],tok=ans||'(blank)';
        if(!combos.has(tok))combos.set(tok,tally());add(combos.get(tok),groups,i);
        if(!ans){blanks++;continue;}
        const selected=/^[A-J]{2,10}$/.test(ans)?[...ans]:[ans];
        if(selected.length>1)multiple++;
        for(const o of selected)add(byOption.get(o),groups,i);
      }
      const options=[...byOption].map(([o,t])=>optionResult(o,t,n,groups,keys[j]));
      const choices=Object.fromEntries([...combos].map(([o,t])=>[o,t.count]));
      const responseCombinations=[...combos].map(([response,t])=>({response,count:t.count,frequency:t.count/n*100,d:groups.available?difference(t.u,t.l,groups):null,correct:!!w.units[j]&&correctAnswer(response==='(blank)'?'':response,keys[j],m[j])}));
      // Pearson correlation of X (0/1) and rest score Y=total−X. Exact integer sums before square root.
      let pointBiserial=null;
      if(corrected&&w.units[j]&&n>1&&ct.count>0&&ct.count<n){const N=BigInt(n),X=BigInt(ct.count),XY=BigInt(correctTotal-ct.count),Y=BigInt(binarySumAll-ct.count),YY=BigInt(binarySqAll-2*correctTotal+ct.count),vx=X*(N-X),vy=N*YY-Y*Y;if(vx>0n&&vy>0n)pointBiserial=Math.max(-1,Math.min(1,Number(N*XY-X*Y)/Math.sqrt(Number(vx)*Number(vy))));}
      return itemBase(j,ct.count,n,!!w.units[j],groups.available?difference(ct.u,ct.l,groups):null,options,choices,{pointBiserial,tailDifficulty:groups.available&&w.units[j]?(ct.u/groups.ud+ct.l/groups.ld)/(2*groups.g):null,upperCorrect:groups.available?ct.u/groups.ud:null,lowerCorrect:groups.available?ct.l/groups.ld:null,blankCount:blanks,multipleCount:multiple,responseCombinations,scoringMode:m[j]},profile);
    });
    const totals=totalsUnits.map(v=>v/w.scale),total=w.max/w.scale,desc=describe(totals);
    // Divide before multiplying by 100; exact integer score ties use totalsUnits.
    const denom=BigInt(w.max),sumUnits=totalsUnits.reduce((s,v)=>s+BigInt(v),0n);
    const pct=totalsUnits.map(v=>ratioPercent(BigInt(v),denom));
    const passed=totalsUnits.filter(v=>percentageAtLeast(BigInt(v),denom,passThreshold)).length;
    const views=proficiencyViews(options.learnerScale,profile,sumUnits,denom,n,totalsUnits);
    const {band:learnerBand,levels:proficiency,counts:proficiencyCounts}=views[0];
    const active=perItem.filter(i=>i.p!==null),N=BigInt(n),binarySum=binaryTotals.reduce((s,v)=>s+BigInt(v),0n),binarySquares=binaryTotals.reduce((s,v)=>s+BigInt(v)*BigInt(v),0n);
    const varianceNumerator=N*binarySquares-binarySum*binarySum,binaryVariance=Number(varianceNumerator)/Number(N*N);
    let kr20=null;
    if(n>1&&active.length>1&&varianceNumerator>0n){
      const sumPQNumerator=active.reduce((s,i)=>s+BigInt(i.correct)*BigInt(n-i.correct),0n),K=BigInt(active.length);
      kr20=Number(K*(varianceNumerator-sumPQNumerator))/Number((K-1n)*varianceNumerator);
    }
    const reliability={value:kr20,interpretation:classifyReliability(kr20),negative:kr20!==null&&kr20<0,basis:'Unweighted binary scores',itemCount:active.length,variance:binaryVariance,smallSample:n<10,
      reason:kr20===null?'Requires at least two examinees, two scored items and nonzero binary-score variance.':kr20<0?'Negative reliability — investigate scoring and item relationships.':null};
    return {total,...desc,mean:Number(sumUnits)/n/w.scale,mps:ratioPercent(sumUnits,denom*BigInt(n)),examineeCount:n,passed,below:n-passed,threshold:passThreshold,totals,pct,learnerBand,proficiency,proficiencyCounts,perItem,groupPercent,groupSize:groups.g,boundaryTies:groups.ties,groupAvailable:groups.available,nominalGroupSize:n>=2?Math.max(1,Math.min(Math.floor(n/2),Math.round(n*groupPercent/100))):0,groupSizeOverride,profile,proficiencyViews:views,classProficiency:views[0].classLevel,kr20,reliability,methodology:{...methodology,version:profiles.version(profile),...([profiles.DEFAULT,profiles.BEA].includes(profile.preset)?{references:profiles.sourceLinks}:{}),interpretation:profiles.description(profile)}};
  }
  // Counts-only path intentionally does not infer learner-level statistics.
  function scoreAggregate(parsed,key,points,threshold,modes,choiceCounts,groupPercent=27,options={}){
    const profile=profiles.normalize(options.profile);
    const [k,n]=population(parsed,false);validateSettings(threshold,groupPercent);
    const w=pointUnits(points,k),optionCounts=parsed.entryMode==='option-counts';
    requireStat(optionCounts||parsed.entryMode==='aggregate','Invalid aggregate entry mode.');
    const {keys,m,c}=validateRules(optionCounts?key:Array.from({length:k},()=>['A']),optionCounts?modes:null,choiceCounts,k,w.units);
    const source=optionCounts?parsed.optionCounts:parsed.correctCounts;
    requireStat(Array.isArray(source)&&source.length===k,'Aggregate item count mismatch.');
    const perItem=Array.from(source,(raw,j)=>{
      const eligible=!!w.units[j];let correct=0,options=[],choices={},unanswered=null;
      if(optionCounts){
        requireStat(raw&&typeof raw==='object'&&!Array.isArray(raw),'Missing option counts.');
        const domain=Array.from({length:c[j]},(_,i)=>String.fromCharCode(65+i));
        requireStat(!eligible||m[j]==='any'&&keys[j].every(x=>domain.includes(x)),'Option totals require single-choice letter keys; use complete responses for other formats.');
        const parseCount=v=>{if(v===null||v===undefined||typeof v==='string'&&!v.trim())return 0;requireStat((typeof v==='number'||typeof v==='string')&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=n,'Invalid option count.');return Number(v);};
        for(const [o,v] of Object.entries(raw))requireStat(domain.includes(o)||parseCount(v)===0,'Unexpected populated option '+o+'.');
        choices=Object.fromEntries(domain.map(o=>[o,parseCount(raw[o])]));
        const sum=Object.values(choices).reduce((a,b)=>a+b,0);
        requireStat(sum<=n,'Option totals exceed examinee count.');
        unanswered=n-sum;correct=keys[j].reduce((s,o)=>s+(choices[o]||0),0);
        options=domain.map(o=>optionResult(o,{count:choices[o]},n,null,keys[j]));
        if(unanswered)choices['Unanswered / other']=unanswered;
      }else{requireStat(Number.isSafeInteger(raw)&&raw>=0&&raw<=n,'Invalid correct count.');correct=raw;}
      return itemBase(j,correct,n,eligible,null,options,choices,{aggregateOnly:true,optionCountsAvailable:optionCounts,unanswered},profile);
    });
    const total=w.max/w.scale,sumUnits=perItem.reduce((s,i,j)=>s+BigInt(i.correct)*BigInt(w.units[j]),0n),mean=Number(sumUnits)/n/w.scale;
    const views=proficiencyViews(options.learnerScale,profile,sumUnits,BigInt(w.max),n);
    return {aggregateOnly:true,optionCountsAvailable:optionCounts,total,mean,mps:ratioPercent(sumUnits,BigInt(w.max)*BigInt(n)),examineeCount:n,correctPoints:Number(sumUnits)/w.scale,possiblePoints:total*n,
      median:null,sd:null,variance:null,lowest:null,highest:null,range:null,passed:null,below:null,threshold,groupPercent,groupSize:0,groupAvailable:false,totals:[],pct:[],proficiency:null,proficiencyCounts:null,perItem,kr20:null,reliability:{value:null,interpretation:null,reason:'Complete learner responses required.'},profile,proficiencyViews:views,classProficiency:views[0].classLevel,methodology:{...methodology,version:profiles.version(profile),...([profiles.DEFAULT,profiles.BEA].includes(profile.preset)?{references:profiles.sourceLinks}:{}),interpretation:profiles.description(profile)}};
  }
  function competencyMastery(analysis,points,rows,map){
    requireStat(analysis&&Array.isArray(analysis.perItem)&&Array.isArray(rows)&&Array.isArray(map),'Invalid competency mapping.');
    const k=analysis.perItem.length,w=pointUnits(points,k);
    requireStat(map.length<=k,'Competency mapping exceeds item count.');
    const N=BigInt(analysis.examineeCount);requireStat(N>0n,'Invalid competency population.');
    const groups=rows.map((row,i)=>({index:i,id:row.id??null,text:String(row.text??''),itemCount:0,weight:0,earned:0n,correct:0n}));
    let unmapped=0,excluded=0;
    analysis.perItem.forEach((item,j)=>{
      const idx=map[j];requireStat(idx==null||Number.isInteger(idx)&&idx>=0&&idx<groups.length,'Invalid competency mapping for item '+(j+1)+'.');
      if(item.p===null){excluded++;return;}
      if(idx==null){unmapped++;return;}
      const g=groups[idx];g.itemCount++;g.correct+=BigInt(item.correct);g.weight+=w.units[j];g.earned+=BigInt(w.units[j])*BigInt(item.correct);
    });
    return {unmapped,excluded,rows:groups.map(g=>({index:g.index,id:g.id,text:g.text,itemCount:g.itemCount,possiblePointsPerLearner:g.weight/w.scale,mastery:g.weight?ratioPercent(g.earned,BigInt(g.weight)*N):null,interpretation:g.weight?ratioBand(g.earned,BigInt(g.weight)*N,'mastery',analysis.profile):null,correctResponses:Number(g.correct),possibleResponses:Number(BigInt(g.itemCount)*N),responsePercentage:g.itemCount?ratioPercent(g.correct,BigInt(g.itemCount)*N):null,responseProficiency:g.itemCount?ratioBand(g.correct,BigInt(g.itemCount)*N,'proficiency',analysis.profile):null}))};
  }
  // Per-competency learner evidence is only computed for complete individual data.
  // Exact weighted criterion comparison reuses the approved statistical engine.
  function learnerCompetencyEvidence(parsed,key,points,modes,choiceCounts,rows,map,threshold,includeMembers=false,includeScores=false){
    const [k,n]=population(parsed,true);validateSettings(threshold,27);
    const w=pointUnits(points,k),{keys,m}=validateRules(key,modes,choiceCounts,k,w.units);
    requireStat(!parsed.invalidCells&&Array.isArray(rows)&&Array.isArray(map)&&map.length<=k,'Invalid learner competency evidence.');
    const groups=rows.map(()=>({items:[],possible:0n,below:0,members:[],scores:[]}));
    for(let j=0;j<k;j++){const i=map[j];requireStat(i==null||Number.isInteger(i)&&i>=0&&i<groups.length,'Invalid competency mapping.');if(i!=null&&w.units[j]){groups[i].items.push(j);groups[i].possible+=BigInt(w.units[j]);}}
    for(const [index,l] of parsed.learners.entries()){
      requireStat(Array.isArray(l.answers)&&l.answers.length===k,'Incomplete learner response row.');
      for(const g of groups){if(!g.possible)continue;let earned=0n;for(const j of g.items){const t=responseToken(l.answers[j]);requireStat(t.valid,'Invalid learner response.');if(correctAnswer(t.value,keys[j],m[j]))earned+=BigInt(w.units[j]);}if(includeScores)g.scores.push({earned:Number(earned)/w.scale,possible:Number(g.possible)/w.scale,percent:ratioPercent(earned,g.possible)});
        if(!percentageAtLeast(earned,g.possible,threshold)){g.below++;if(includeMembers)g.members.push(index);}}
    }
    return groups.map(g=>g.possible?{below:g.below,examinees:n,...(includeMembers?{members:g.members}:{}),...(includeScores?{scores:g.scores}:{})}:null);
  }
  return {learnerBands,csvRowKind,parseCSV,extract,extractRows,extractOfficialKeys,score,scoreAggregate,competencyMastery,learnerCompetencyEvidence,methodology,bands,profiles,classifyDifficulty,classifyDiscrimination,classifyReliability,classifyPercent,correctAnswer,questionNumber,keyToken,responseToken,MAX_BYTES};
});
