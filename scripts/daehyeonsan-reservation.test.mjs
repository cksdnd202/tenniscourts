import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  const require = (name) => {
    if (!(name in imports)) throw new Error(`Unexpected import: ${name}`);
    return imports[name];
  };
  new Function("module", "exports", "require", outputText)(module, module.exports, require);
  return module.exports;
}

const seoul = load("../src/lib/seoulReservation.ts");
const match = load("../src/lib/daehyeonsanReservation.ts", { "./seoulReservation": seoul });
const courts = match.DAEHYEONSAN_COURT_IDS.map((id, index) => ({
  id,
  sport_type: "tennis",
  basic_city: "성동구",
  basic_address: "서울특별시 성동구 금호로 172-1",
  basic_court_name: `대현산배수지${index < 2 ? 1 : 2}(${index % 2 ? "토/일/공휴일" : "평일"})`,
}));

function row(target, year, id) {
  const svcId = `S${id}`;
  return {
    svcId,
    svcName: `테니스장${target.number}(${target.session})-${year}년 응봉공원(대현산배수지)`,
    svcUrl: `https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=${svcId}`,
    areaName: "성동구",
    placeName: "응봉공원",
    raw: `<MINCLASSNM>테니스장</MINCLASSNM><RCPTENDDT>${year}-12-31 17:00:00.0</RCPTENDDT>`,
  };
}
const rows = courts.flatMap((court, index) => [
  row(match.getDaehyeonsanCourt(court), 2026, 10 + index),
  row(match.getDaehyeonsanCourt(court), 2027, 20 + index),
]);

test("each configured court resolves its own weekday/weekend notice in both years", () => {
  courts.forEach((court, index) => {
    assert.deepEqual(
      match.getDaehyeonsanOptions(match.getDaehyeonsanCourt(court), rows, "2026-12-19")
        .map(({ row, year }) => [year, row.svcId]),
      [[2026, `S${10 + index}`], [2027, `S${20 + index}`]],
    );
  });
});

test("an ambiguous official notice, mismatched facility, or mismatched URL is never chosen", () => {
  const target = match.getDaehyeonsanCourt(courts[0]);
  assert.deepEqual(match.getDaehyeonsanOptions(target, [rows[0], rows[0]], "2026-12-19"), []);
  assert.deepEqual(match.getDaehyeonsanOptions(target, [{ ...rows[0], placeName: "응봉산" }], "2026-12-19"), []);
  assert.deepEqual(match.getDaehyeonsanOptions(target, [{ ...rows[0], svcUrl: rows[2].svcUrl }], "2026-12-19"), []);
  assert.deepEqual(match.getDaehyeonsanOptions(target, [rows[2]], "2026-12-19"), []);
});

test("same address and display name are insufficient unless the exact tennis court ID is allowlisted", () => {
  assert.equal(match.getDaehyeonsanCourt({ ...courts[0], id: "other" }), null);
  for (const sport_type of ["badminton", "basketball", "futsal"]) {
    assert.equal(match.getDaehyeonsanCourt({ ...courts[0], sport_type }), null);
  }
  assert.equal(match.getDaehyeonsanCourt({ ...courts[0], basic_court_name: courts[2].basic_court_name }), null);
});

test("Korea New Year does not keep the previous year's link", () => {
  assert.equal(match.getDaehyeonsanDate(new Date("2026-12-31T14:59:59Z")), "2026-12-31");
  const date = match.getDaehyeonsanDate(new Date("2026-12-31T15:00:00Z"));
  assert.equal(date, "2027-01-01");
  assert.deepEqual(match.getDaehyeonsanOptions(match.getDaehyeonsanCourt(courts[0]), rows, date).map(({ year }) => year), [2027]);
});

test("feed outage can only use an existing link independently tagged for the correct court and year", () => {
  const stored = { source_service_name: rows[0].svcName, source_service_id: rows[0].svcId, booking_site_link: rows[0].svcUrl };
  assert.equal(match.getStoredDaehyeonsanUrl(stored, match.getDaehyeonsanCourt(courts[0]), 2026), rows[0].svcUrl);
  assert.equal(match.getStoredDaehyeonsanUrl(stored, match.getDaehyeonsanCourt(courts[2]), 2026), null);
  assert.equal(match.getStoredDaehyeonsanUrl(stored, match.getDaehyeonsanCourt(courts[0]), 2027), null);
});
