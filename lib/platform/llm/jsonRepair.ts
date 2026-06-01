/**
 * Heuristically repair LLM JSON that is almost valid.
 *
 * It handles two common failures:
 * - a Markdown ```json fence around the JSON
 * - unescaped ASCII quotes embedded inside string values
 */
export function tryRepairJson(text: string): string | null {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");

  const firstObj = s.indexOf("{");
  const firstArr = s.indexOf("[");
  const start =
    firstObj === -1 ? firstArr : firstArr === -1 ? firstObj : Math.min(firstObj, firstArr);
  if (start === -1) return null;
  s = s.slice(start);

  let out = "";
  let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "\\" && inStr) {
      out += c + (s[i + 1] ?? "");
      i++;
      continue;
    }
    if (c === '"') {
      if (!inStr) {
        inStr = true;
        out += c;
      } else {
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j]!)) j++;
        const next = s[j];
        if (next === "," || next === "}" || next === "]" || next === ":" || next === undefined) {
          inStr = false;
          out += c;
        } else {
          out += '\\"';
        }
      }
    } else {
      out += c;
    }
  }

  try {
    JSON.parse(out);
    return out;
  } catch {
    return null;
  }
}
