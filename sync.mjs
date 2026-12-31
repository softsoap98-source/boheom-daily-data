// 사용법: node sync.mjs <Claude 페이지의 index.html>
// Claude 페이지에 든 호, 시리즈, 구독 코드 키를 이 저장소의 JSON 파일로 나눠 씁니다.
// 암호화된 내용은 풀지 않고 그대로 옮깁니다. 바뀐 것이 없으면 파일도 바뀌지 않습니다.
export async function split(h) {
  if (h.split("<!--ISSUES-END-->").length !== 2) throw Error("원본이 아닙니다");
  const J = o => JSON.stringify(o), lines = a => "[\n" + a.map(J).join(",\n") + "\n]";
  const pick = c => [...h.matchAll(new RegExp('<script type="application/json" class="' + c + '">(.*?)</script>', "gs"))].map(m => JSON.parse(m[1]));
  const keys = [...h.matchAll(/<script type="application\/json" id="subkeys">(.*?)<\/script>/gs)];
  if (keys.length !== 1) throw Error("subkeys");
  const K = JSON.parse(keys[0][1]), issues = pick("issue"), series = pick("series");
  if (!K.s || !Object.keys(K.k || {}).length) throw Error("구독 코드 키가 비어 있습니다");
  if (!issues.length || new Set(issues.map(d => d.date)).size !== issues.length) throw Error("호가 없거나 날짜가 겹칩니다");
  issues.sort((a, b) => a.date < b.date ? -1 : 1);
  const stubs = [], by = {};
  let salt = "";
  for (const d of issues) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d.date)) throw Error("날짜: " + d.date);
    if (d.e === undefined) { stubs.push(d); continue; }
    const { s, v, e, ...rest } = d;
    if (!s || !v || typeof e !== "string") throw Error("잠긴 호의 형식: " + d.date);
    stubs.push({ ...rest, e: 1 });
    (by[d.date.slice(0, 7)] ||= []).push({ date: d.date, s, v, e });
    salt = s;
  }
  const files = { "keys.json": J(K), "series.json": lines(series) }, months = {};
  for (const m of Object.keys(by)) {
    const t = files["m/" + m + ".json"] = lines(by[m]);
    // 내용이 바뀔 때만 값이 바뀌어, 독자는 바뀐 달만 새로 받는다
    months[m] = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].slice(0, 7).map(x => x.toString(16).padStart(2, "0")).join("");
  }
  files["index.json"] = '{"salt":' + J(salt) + ',"months":' + J(months) + ',"issues":' + lines(stubs) + "}";
  return { files, last: issues.at(-1).date, count: issues.length };
}
if (globalThis.process?.argv?.[2]) {
  const fs = await import("node:fs"), r = await split(fs.readFileSync(process.argv[2], "utf8"));
  const had = fs.existsSync("index.json") ? JSON.parse(fs.readFileSync("index.json", "utf8")).issues.length : 0;
  if (r.count < had) throw Error("호가 " + had + "개에서 " + r.count + "개로 줄었습니다");
  fs.mkdirSync("m", { recursive: true });
  for (const [f, t] of Object.entries(r.files)) fs.writeFileSync(f, t);
  console.log("ok", r.last);
}
