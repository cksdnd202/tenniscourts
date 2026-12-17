"use client";
import type { CourtFeePriceVariant } from "../types";

export function FeePriceVariantsEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const rows: CourtFeePriceVariant[] = JSON.parse(value || "[]");
  const save = (next: CourtFeePriceVariant[]) => onChange(JSON.stringify(next));
  function update(index: number, key: keyof CourtFeePriceVariant, value: string) {
    const numeric = ["basis_hours", "weekday_price", "weekend_price"].includes(key);
    save(rows.map((row, i) => i === index ? { ...row, [key]: value === "" ? null : numeric ? Number(value) : value } : row));
  }
  return <fieldset className="grid gap-3 rounded-lg border border-[#3c3c3c] p-3">
    <legend className="px-2 text-sm text-white">시간대·이용 단위별 요금</legend>
    <p className="text-xs text-[#a7a7a7]">확인된 구분만 입력하세요. 구분 요금이 있으면 아래 기존 단일 요금 대신 표시합니다. 빈 항목은 미확인으로 보존합니다.</p>
    {rows.map((row, index) => <div key={index} className="grid gap-2 rounded-lg bg-[#191B1E] p-3 sm:grid-cols-2">
      {([
        ["court_type", "실내·외", [["", "미확인"], ["indoor", "실내"], ["outdoor", "실외"]]],
        ["period", "시간대", [["", "미확인"], ["day", "주간"], ["night", "야간"], ["all_day", "종일"]]],
        ["unit", "이용 단위", [["", "미확인"], ["court", "코트 1면"], ["person", "1인"]]],
      ] as const).map(([key, title, choices]) => <label key={key} className="grid gap-1 text-xs text-[#b0b0b0]">{title}<select className="rounded border border-[#444] bg-black p-2 text-white" value={row[key] ?? ""} onChange={e => update(index, key, e.target.value)}>{choices.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>)}
      {([["basis_hours", "기준 시간(시간)"], ["weekday_price", "평일 요금(원)"], ["weekend_price", "주말·공휴일 요금(원)"]] as const).map(([key,title]) => <label key={key} className="grid gap-1 text-xs text-[#b0b0b0]">{title}<input className="rounded border border-[#444] bg-black p-2 text-white" type="number" min={key === "basis_hours" ? 0.25 : 0} max={key === "basis_hours" ? 24 : 2147483647} step={key === "basis_hours" ? 0.25 : 1} placeholder="미확인" value={row[key] ?? ""} onChange={e => update(index,key,e.target.value)} /></label>)}
      <button type="button" className="w-fit text-xs text-red-300" onClick={() => save(rows.filter((_,i) => i !== index))}>구분 요금 삭제</button>
    </div>)}
    <button type="button" disabled={rows.length >= 24} className="w-fit rounded border border-[#555] px-3 py-2 text-xs text-white disabled:opacity-40" onClick={() => save([...rows,{ court_type:null, period:null, unit:null, basis_hours:null, weekday_price:null, weekend_price:null }])}>구분 요금 추가</button>
  </fieldset>;
}
