"use client";

import Image from "next/image";
import { BookingRulesCompactContent } from "../BookingRulesContent";
import { FeePriceVariantsEditor } from "./FeePriceVariantsEditor";
import dialogStyles from "./AdminCourtDialog.module.css";
import { SPORT_SURFACES } from "@/lib/sports";
import { FUTSAL_ENVIRONMENT_FIELDS } from "@/lib/futsalEnvironment";
import { getCourtAmenities, AMENITY_STATUSES, amenityFormRows, type CourtAmenityStatus } from "@/lib/courtAmenities";
import { useEffect, useMemo, useState } from "react";
import type { Court, CourtBlogLink, CourtBookingRule, CourtBookingRuleFee, CourtSurfaceType, SportType } from "../types";
import { CheckingContent } from "../CheckingContent";
import { FixedScheduleContent } from "../FixedScheduleContent";
import { IrregularContent } from "../IrregularContent";
import { LotteryContent } from "../LotteryContent";
import { OnSiteContent } from "../OnSiteContent";
import { OrdinalContent } from "../ordinal";
import { PhoneContent } from "../PhoneContent";
import { RollingContent } from "../RollingContent";
import { supabase } from "@/lib/supabase";
import { hasPriorityEligibility } from "@/lib/bookingEligibility";
import { getPhoneReservationHref, isPhoneReservationCourt } from "@/lib/phoneReservation";
import {
  getNextNormalBookingOpen,
  getNextOwnerBookingOpen,
  getPriorityBookingLabel,
  type NextOpenResult,
} from "@/lib/nextBookingOpen";
import { getCourtDetailPath } from "@/lib/courtPath";
import { getBookingRuleCondition, getBookingRuleTargetText } from "@/lib/bookingRuleDisplay";
import { fmt, formatTime, td, tdIcon, th } from "../styles";

type CourtForm = Partial<Court>;
type CourtSortKey = "name" | "updated_at" | "use_or_not";
type SortDirection = "asc" | "desc";
type CourtBlogLinkDraft = Partial<CourtBlogLink>;
type CourtBookingRuleDraft = Partial<CourtBookingRule>;
type RulePreviewMode = "full" | "grouped" | "compact";
type CourtFeeDraft = {
  id: string;
  bookingRuleId: string;
  isFree: boolean;
  priceBasisHours: string;
  priceVariantsJson: string;
  outdoorWeekdayPrice: string;
  outdoorWeekendPrice: string;
  indoorWeekdayPrice: string;
  indoorWeekendPrice: string;
  lightingFeeSeparate: boolean;
  lightingFeeAmount: string;
  lightingFeeBasisHours: string;
  lightingStartTime: string;
};
type CourtFeeTextField =
  | "bookingRuleId"
  | "priceBasisHours"
  | "priceVariantsJson"
  | "outdoorWeekdayPrice"
  | "outdoorWeekendPrice"
  | "indoorWeekdayPrice"
  | "indoorWeekendPrice"
  | "lightingFeeAmount"
  | "lightingFeeBasisHours"
  | "lightingStartTime";

type SeoulRuleCandidate = {
  serviceId: string | null;
  serviceName: string;
  serviceUrl: string;
  areaName: string;
  placeName: string;
  minTime: string;
  maxTime: string;
  receptionPeriod: string;
  usePeriod: string;
  bookingRoundLabel: string;
  usagePeriodLabel: string;
  score: number;
};

type FieldConfig = {
  key: keyof Court;
  label: string;
  type?: "text" | "textarea" | "number" | "time" | "select" | "boolean";
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
};

const emptyForm: CourtForm = {
  sport_type: "tennis",
  basic_owner_type: null,
  court_count_hard_indoor: 0,
  court_count_hard_outdoor: 0,
  court_count_grass_indoor: 0,
  court_count_grass_outdoor: 0,
  court_count_clay_indoor: 0,
  court_count_clay_outdoor: 0,
  use_or_not: false,
  booking_eligibility_first: null,
  booking_eligibility_second: null,
  booking_normal_iscurrentmonth: false,
  booking_online_reserve_possible: null,
  booking_today_booking_possible: null,
};

const previewCardClass =
  "grid min-h-[380px] content-start rounded-xl border border-transparent bg-[#191B1E] p-5 gap-2 min-w-0";

const rulePreviewModeLabels: Record<RulePreviewMode, string> = {
  full: "전체형",
  grouped: "묶음형",
  compact: "압축형",
};
const TEMP_BOOKING_RULE_ID_PREFIX = "temp-booking-rule-";

function createTempBookingRuleId() {
  return `${TEMP_BOOKING_RULE_ID_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createCourtFeeDraft(bookingRuleId: string): CourtFeeDraft {
  return {
    id: `temp-court-fee-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    bookingRuleId,
    isFree: false,
    priceBasisHours: "1",
    priceVariantsJson: "[]",
    outdoorWeekdayPrice: "",
    outdoorWeekendPrice: "",
    indoorWeekdayPrice: "",
    indoorWeekendPrice: "",
    lightingFeeSeparate: false,
    lightingFeeAmount: "",
    lightingFeeBasisHours: "1",
    lightingStartTime: "",
  };
}

function formatPriceInput(value: string) {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function toCourtFeeDraft(fee: CourtBookingRuleFee): CourtFeeDraft {
  return {
    id: fee.id,
    bookingRuleId: fee.booking_rule_id,
    isFree: Boolean(fee.is_free),
    priceBasisHours: String(fee.price_basis_hours ?? 1),
    priceVariantsJson: JSON.stringify(fee.price_variants ?? []),
    outdoorWeekdayPrice:
      fee.outdoor_weekday_price == null ? "" : String(fee.outdoor_weekday_price),
    outdoorWeekendPrice:
      fee.outdoor_weekend_price == null ? "" : String(fee.outdoor_weekend_price),
    indoorWeekdayPrice:
      fee.indoor_weekday_price == null ? "" : String(fee.indoor_weekday_price),
    indoorWeekendPrice:
      fee.indoor_weekend_price == null ? "" : String(fee.indoor_weekend_price),
    lightingFeeSeparate: Boolean(fee.lighting_fee_separate),
    lightingFeeAmount:
      fee.lighting_fee_amount == null ? "" : String(fee.lighting_fee_amount),
    lightingFeeBasisHours: String(
      fee.lighting_fee_basis_hours ?? fee.price_basis_hours ?? 1
    ),
    lightingStartTime: fee.lighting_start_time?.slice(0, 5) ?? "",
  };
}

function toCourtFeePayload(fee: CourtFeeDraft): CourtBookingRuleFee {
  return {
    id: fee.id,
    booking_rule_id: fee.bookingRuleId,
    is_free: fee.isFree,
    price_basis_hours: Number(fee.priceBasisHours) as 1 | 2 | 3,
    price_variants: JSON.parse(fee.priceVariantsJson || "[]"),
    outdoor_weekday_price:
      fee.outdoorWeekdayPrice === "" ? null : Number(fee.outdoorWeekdayPrice),
    outdoor_weekend_price:
      fee.outdoorWeekendPrice === "" ? null : Number(fee.outdoorWeekendPrice),
    indoor_weekday_price:
      fee.indoorWeekdayPrice === "" ? null : Number(fee.indoorWeekdayPrice),
    indoor_weekend_price:
      fee.indoorWeekendPrice === "" ? null : Number(fee.indoorWeekendPrice),
    lighting_fee_separate: fee.lightingFeeSeparate,
    lighting_fee_amount:
      fee.lightingFeeSeparate && fee.lightingFeeAmount !== ""
        ? Number(fee.lightingFeeAmount)
        : null,
    lighting_fee_basis_hours:
      fee.lightingFeeSeparate && fee.lightingFeeAmount !== ""
        ? (Number(fee.lightingFeeBasisHours) as 1 | 2 | 3)
        : null,
    lighting_start_time:
      fee.lightingFeeSeparate && fee.lightingStartTime ? fee.lightingStartTime : null,
  };
}

function courtFeeHasAnyPrice(fee: CourtFeeDraft) {
  return Boolean(
    JSON.parse(fee.priceVariantsJson || "[]").length || fee.outdoorWeekdayPrice ||
      fee.outdoorWeekendPrice ||
      fee.indoorWeekdayPrice ||
      fee.indoorWeekendPrice
  );
}

function createEmptyBlogLinks(): CourtBlogLinkDraft[] {
  return Array.from({ length: 3 }, (_, index) => ({
    url: "",
    title: "",
    description: "",
    thumbnail_url: "",
    source: "",
    sort_order: index,
  }));
}

function createEmptyBookingRuleDraft(courtId: string, sortOrder = 0): CourtBookingRuleDraft {
  return {
    court_id: courtId,
    label: "",
    eligibility: "normal",
    target_condition: "",
    rule_type: "fixed_schedule",
    open_type: "day",
    open_day_of_month: null,
    open_day_of_week: null,
    open_ordinal: null,
    open_time: "",
    open_offset: "다음달",
    open_date_adjustment: "none",
    interval_weeks: null,
    anchor_date: null,
    lottery_desc: "",
    reservation_url: "",
    booking_round_label: "",
    usage_period_label: "",
    is_active: true,
    sort_order: sortOrder,
  };
}

function createSeoulCandidateBookingRuleDraft(sortOrder = 10): CourtBookingRule {
  return {
    id: createTempBookingRuleId(),
    court_id: "",
    label: "예약 정보 확인 필요",
    eligibility: "normal",
    rule_type: "checking",
    open_type: null,
    open_day_of_month: null,
    open_day_of_week: null,
    open_ordinal: null,
    open_time: null,
    open_offset: null,
    open_date_adjustment: "none",
    interval_weeks: null,
    anchor_date: null,
    lottery_desc: null,
    reservation_url: null,
    booking_round_label: null,
    usage_period_label: null,
    is_active: true,
    sort_order: sortOrder,
  };
}

function cloneBookingRulesForImport(
  rules: CourtBookingRule[] | null | undefined,
  courtId: string
): CourtBookingRule[] {
  return sortBookingRules(rules).map((rule, index) => ({
    ...rule,
    id: createTempBookingRuleId(),
    court_id: courtId,
    sort_order: numberOrNull(rule.sort_order) ?? (index + 1) * 10,
  }));
}

async function adminFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("어드민 기능은 로그인이 필요합니다.");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);

  return fetch(input, {
    ...init,
    headers,
  });
}

async function readAdminResponse(response: Response, fallbackMessage: string) {
  const text = await response.text();
  let data: any = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new Error(
      data.error ??
        `${fallbackMessage} 서버 응답이 비어 있습니다. Vercel 환경변수(SUPABASE_SERVICE_ROLE_KEY)를 확인해 주세요.`
    );
  }

  return data;
}

const fields: FieldConfig[] = [
  { key: "use_or_not", label: "노출 여부", type: "boolean" },
  {
    key: "sport_type",
    label: "종목",
    type: "select",
    options: [
      { label: "테니스", value: "tennis" },
      { label: "배드민턴", value: "badminton" },
      { label: "농구", value: "basketball" },
      { label: "풋살", value: "futsal" },
    ],
  },
  { key: "basic_court_name", label: "시설명" },
  { key: "slug", label: "상세페이지 slug" },
  {
    key: "basic_owner_type",
    label: "운영 주체",
    type: "select",
    options: [
      { label: "NULL", value: "" },
      { label: "시립", value: "시립" },
      { label: "구립", value: "구립" },
      { label: "사설", value: "사설" },
    ],
  },
  { key: "basic_region", label: "지역" },
  { key: "basic_city", label: "시/군/구" },
  { key: "basic_address", label: "주소", type: "textarea" },
  { key: "basic_map_link", label: "지도 링크" },
  { key: "basic_latitude", label: "위도", type: "number" },
  { key: "basic_longitude", label: "경도", type: "number" },
  { key: "time_of_use_same", label: "평일/주말 이용시간 동일", type: "boolean" },
  { key: "basic_time_of_use_weekday_from", label: "평일 이용 시작", type: "time" },
  { key: "basic_time_of_use_weekday_to", label: "평일 이용 종료", type: "time" },
  { key: "basic_time_of_use_weekend_from", label: "주말 이용 시작", type: "time" },
  { key: "basic_time_of_use_weekend_to", label: "주말 이용 종료", type: "time" },
  { key: "booking_site_link", label: "예약 사이트 링크" },
  { key: "booking_reception_time", label: "예약 접수 시간" },
  { key: "booking_open_time_local", label: "예약 오픈 시간 local", type: "time" },
  {
    key: "booking_rule_type",
    label: "예약 규칙",
    type: "select",
    options: [
      { label: "선택 안 함", value: "" },
      { label: "고정 일정(fixed_schedule)", value: "fixed_schedule" },
      { label: "상시/롤링(rolling)", value: "rolling" },
      { label: "추첨(lottery)", value: "lottery" },
      { label: "전화(phone)", value: "phone" },
      { label: "현장(on_site)", value: "on_site" },
  { label: "실외 개방", value: "outdoor_open" },
      { label: "비정기(irregular)", value: "irregular" },
      { label: "확인 필요(checking)", value: "checking" },
      { label: "순번제(ordinal, 몇 번째 요일인지)", value: "ordinal" },
    ],
  },
  { key: "booking_lottery_desc", label: "추첨 방식" },
  {
    key: "booking_open_type",
    label: "오픈 타입",
    type: "select",
    options: [
      { label: "선택 안 함", value: "" },
      { label: "일자(day)", value: "day" },
      { label: "요일(week)", value: "week" },
    ],
  },
  {
    key: "booking_eligibility_first",
    label: "1순위 자격",
    type: "select",
    options: [
      { label: "NULL", value: "" },
      { label: "resident(구민)", value: "resident" },
      { label: "citizen(시민)", value: "citizen" },
      { label: "inhabitant(주민)", value: "inhabitant" },
    ],
  },
  { key: "booking_open_day_owner", label: "1순위 자격 오픈 일자", type: "number" },
  { key: "booking_open_time_owner", label: "1순위 자격 오픈 시간", type: "time" },
  {
    key: "booking_eligibility_second",
    label: "2순위 자격",
    type: "select",
    options: [
      { label: "NULL", value: "" },
      { label: "normal(전체)", value: "normal" },
      { label: "none", value: "none" },
    ],
  },
  { key: "booking_open_day_normal", label: "전체 오픈 일자", type: "number" },
  { key: "booking_open_time_normal", label: "전체 오픈 시간", type: "time" },
  { key: "booking_open_offset", label: "오픈되는 범위", placeholder: "예 : 13 또는 다음달" },
  { key: "booking_normal_iscurrentmonth", label: "전체 예약 이번달 기준", type: "boolean" },
  {
    key: "booking_open_day_of_month",
    label: "월 오픈 일자",
    type: "select",
    options: [
      { label: "선택 안 함", value: "" },
      { label: "1(첫째주)", value: "1" },
      { label: "2(둘째주)", value: "2" },
      { label: "3(셋째주)", value: "3" },
      { label: "4(넷째주)", value: "4" },
      { label: "5(다섯째주)", value: "5" },
      { label: "-1(마지막주)", value: "-1" },
    ],
  },
  {
    key: "booking_open_day_of_week",
    label: "오픈 요일",
    type: "select",
    options: [
      { label: "선택 안 함", value: "" },
      { label: "0(일요일)", value: "0" },
      { label: "1(월요일)", value: "1" },
      { label: "2(화요일)", value: "2" },
      { label: "3(수요일)", value: "3" },
      { label: "4(목요일)", value: "4" },
      { label: "5(금요일)", value: "5" },
      { label: "6(토요일)", value: "6" },
    ],
  },
  {
    key: "booking_open_ordinal",
    label: "예약 오픈 주차",
    type: "select",
    options: [
      { label: "선택 안 함", value: "" },
      { label: "1(첫 번째 주)", value: "1" },
      { label: "2(두 번째 주)", value: "2" },
      { label: "3(세 번째 주)", value: "3" },
      { label: "4(네 번째 주)", value: "4" },
      { label: "-1(마지막 주)", value: "-1" },
      { label: "-2(첫 번째 영업일)", value: "-2" },
    ],
  },
  { key: "court_count_hard_indoor", label: "하드 실내", type: "number" },
  { key: "court_count_hard_outdoor", label: "하드 실외", type: "number" },
  { key: "court_count_grass_indoor", label: "잔디 실내", type: "number" },
  { key: "court_count_grass_outdoor", label: "잔디 실외", type: "number" },
  { key: "court_count_clay_indoor", label: "클레이 실내", type: "number" },
  { key: "court_count_clay_outdoor", label: "클레이 실외", type: "number" },
  {
    key: "booking_booking_provide",
    label: "예약 제공 방식",
    type: "select",
    options: [
      { label: "NULL", value: "" },
      { label: "앱/웹 서비스(app_web_service)", value: "app_web_service" },
      { label: "네이버(naver)", value: "naver" },
      { label: "사설 사이트(private_site)", value: "private_site" },
      { label: "공공 사이트(public_site)", value: "public_site" },
    ],
  },
  { key: "booking_holiday_week", label: "휴무 주" },
  { key: "booking_online_reserve_possible", label: "온라인 예약 가능", type: "boolean" },
  { key: "booking_today_booking_possible", label: "당일 예약 가능", type: "boolean" },
  { key: "etc_desc", label: "기타 설명", type: "textarea" },
  { key: "public_description", label: "공개용 설명", type: "textarea" },
];

const fieldGroups = [
  {
    title: "기본 정보",
    fields: fields.filter(
      (field) =>
        String(field.key).startsWith("basic_") ||
        field.key === "time_of_use_same" ||
        field.key === "sport_type"
    ),
  },
  {
    title: "코트 정보",
    fields: fields.filter((field) => String(field.key).startsWith("court_")),
  },
  {
    title: "예약 정보",
    fields: fields.filter((field) => String(field.key).startsWith("booking_")),
  },
  {
    title: "기타",
    fields: fields.filter(
      (field) =>
        field.key !== "use_or_not" &&
        field.key !== "time_of_use_same" &&
        !String(field.key).startsWith("basic_") &&
        !String(field.key).startsWith("court_") &&
        !String(field.key).startsWith("booking_")
    ),
  },
].filter((group) => group.fields.length > 0);

const commonBookingFieldKeys = new Set<keyof Court>([
  "booking_site_link",
  "booking_reception_time",
  "booking_booking_provide",
  "booking_online_reserve_possible",
  "booking_today_booking_possible",
  "booking_holiday_week",
]);

const legacyBookingRuleFieldKeys = new Set<keyof Court>([
  "booking_rule_type",
  "booking_lottery_desc",
  "booking_open_type",
  "booking_eligibility_first",
  "booking_open_day_owner",
  "booking_open_time_owner",
  "booking_eligibility_second",
  "booking_open_day_normal",
  "booking_open_time_normal",
  "booking_open_offset",
  "booking_normal_iscurrentmonth",
  "booking_open_day_of_month",
  "booking_open_day_of_week",
  "booking_open_ordinal",
  "booking_open_time_local",
]);

const numberFieldKeys = new Set(
  fields.filter((field) => field.type === "number").map((field) => field.key)
);

const sourceFieldKeys = [
  "source_provider",
  "source_service_id",
  "source_service_name",
  "source_place_name",
  "source_area_name",
  "source_time_min",
  "source_time_max",
  "source_match_key",
  "source_synced_at",
] satisfies Array<keyof Court>;

const courtCountFieldKeys = new Set<keyof Court>([
  "court_count_hard_indoor",
  "court_count_hard_outdoor",
  "court_count_grass_indoor",
  "court_count_grass_outdoor",
  "court_count_clay_indoor",
  "court_count_clay_outdoor",
]);

const courtSurfaceGroups = [
  {
    label: "하드",
    indoor: "court_count_hard_indoor",
    outdoor: "court_count_hard_outdoor",
  },
  {
    label: "잔디",
    indoor: "court_count_grass_indoor",
    outdoor: "court_count_grass_outdoor",
  },
  {
    label: "클레이",
    indoor: "court_count_clay_indoor",
    outdoor: "court_count_clay_outdoor",
  },
] satisfies Array<{ label: string; indoor: keyof Court; outdoor: keyof Court }>;

const badmintonSurfaceGroups = [
  { label: "목재 마루", value: "wood" },
  { label: "PVC·전용 매트", value: "synthetic" },
  { label: "우레탄·탄성 포장", value: "urethane" },
  { label: "인조잔디", value: "artificial_grass" },
  { label: "흙·클레이", value: "clay_soil" },
  { label: "모듈형 스포츠 바닥", value: "modular" },
  { label: "콘크리트·시멘트", value: "concrete" },
  { label: "기타", value: "other" },
  { label: "확인중", value: "pending" },
] satisfies Array<{ label: string; value: CourtSurfaceType }>;

function stringifyValue(value: unknown) {
  if (value === null || value === undefined) return "";
  return String(value);
}

function numberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function dateTimeValue(value: string | null | undefined) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "업데이트 없음";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "업데이트 없음";

  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function FieldLabel({
  field,
  showDbKey,
  className = "",
}: {
  field: FieldConfig;
  showDbKey: boolean;
  className?: string;
}) {
  return (
    <span className={`text-sm text-[#cfcfcf] ${className}`}>
      <span className="block">{field.label}</span>
      {showDbKey ? (
        <span className="mt-1 block break-all font-mono text-[11px] leading-tight text-[#777]">
          {field.key}
        </span>
      ) : null}
    </span>
  );
}

function formatRuleEligibility(value: string | null | undefined) {
  switch (value) {
    case "resident":
      return "구민";
    case "citizen":
      return "시민";
    case "inhabitant":
      return "주민";
    case "non_resident":
      return "타지역";
    case "normal":
      return "전체";
    case "none":
      return "없음";
    default:
      return value || "자격 없음";
  }
}

function formatRuleDisplayText(value: string | null | undefined) {
  return value?.replaceAll("일반", "전체") ?? "";
}

function formatRuleType(value: string | null | undefined) {
  switch (value) {
    case "fixed_schedule":
      return "고정 일정";
    case "rolling":
      return "상시/롤링";
    case "interval_weekly":
      return "주기 반복";
    case "monthly_relative":
      return "다음 달 기준 역산";
    case "lottery":
      return "추첨";
    case "phone":
      return "전화";
    case "outdoor_open":
      return "실외 개방";
    case "on_site":
      return "현장";
    case "irregular":
      return "비정기";
    case "checking":
      return "확인 필요";
    case "ordinal":
      return "순번제";
    default:
      return value || "규칙 없음";
  }
}

function formatRuleOpenType(value: string | null | undefined) {
  switch (value) {
    case "day":
      return "일자";
    case "week":
      return "요일";
    default:
      return value || "-";
  }
}

function formatRuleOpenDateAdjustment(value: string | null | undefined) {
  switch (value) {
    case "next_weekday":
      return "주말이면 다음 평일";
    case "none":
      return "보정 없음";
    default:
      return value || "보정 없음";
  }
}

function formatRuleWeekday(value: number | null | undefined) {
  const labels = ["일", "월", "화", "수", "목", "금", "토"];
  return typeof value === "number" && labels[value] ? `${labels[value]}요일` : "-";
}

function formatRuleOrdinal(value: number | null | undefined) {
  switch (value) {
    case 1:
      return "첫 번째";
    case 2:
      return "두 번째";
    case 3:
      return "세 번째";
    case 4:
      return "네 번째";
    case 5:
      return "다섯 번째";
    case -1:
      return "마지막";
    case -2:
      return "첫 번째 영업일";
    default:
      return typeof value === "number" ? `${value}번째` : "-";
  }
}

function formatRuleWeekOfMonth(value: number | null | undefined) {
  switch (value) {
    case 1:
      return "첫째주";
    case 2:
      return "둘째주";
    case 3:
      return "셋째주";
    case 4:
      return "넷째주";
    case 5:
      return "다섯째주";
    case -1:
      return "마지막주";
    default:
      return typeof value === "number" ? `${value}주차` : "-";
  }
}

function formatRuleDayOfMonth(value: number | null | undefined) {
  if (value === -1) return "말일";
  return typeof value === "number" ? `${value}일` : "-";
}

function formatRuleTime(value: string | null | undefined) {
  if (!value) return "-";
  return value.slice(0, 5);
}

function sortBookingRules(rules: CourtBookingRule[] | null | undefined) {
  return [...(rules ?? [])].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return formatRuleEligibility(a.eligibility).localeCompare(formatRuleEligibility(b.eligibility));
  });
}

function toTimeInputValue(value: string | null | undefined) {
  if (!value) return "";
  return value.slice(0, 5);
}

function normalizeBookingRuleForSave(rule: CourtBookingRuleDraft) {
  return {
    ...rule,
    label: stringifyValue(rule.label).trim() || null,
    eligibility: stringifyValue(rule.eligibility).trim() || null,
    target_condition: stringifyValue(rule.target_condition).trim(),
    rule_type: stringifyValue(rule.rule_type).trim() || null,
    open_type: stringifyValue(rule.open_type).trim() || null,
    open_day_of_month: numberOrNull(rule.open_day_of_month),
    open_day_of_week: numberOrNull(rule.open_day_of_week),
    open_ordinal: numberOrNull(rule.open_ordinal),
    open_time: stringifyValue(rule.open_time).trim() || null,
    open_offset: stringifyValue(rule.open_offset).trim() || null,
    open_date_adjustment: stringifyValue(rule.open_date_adjustment).trim() || "none",
    interval_weeks: numberOrNull(rule.interval_weeks),
    anchor_date: stringifyValue(rule.anchor_date).trim() || null,
    lottery_desc: stringifyValue(rule.lottery_desc).trim() || null,
    reservation_url: stringifyValue(rule.reservation_url).trim() || null,
    booking_round_label: stringifyValue(rule.booking_round_label).trim() || null,
    usage_period_label: stringifyValue(rule.usage_period_label).trim() || null,
    is_active: rule.is_active !== false,
    sort_order: numberOrNull(rule.sort_order) ?? 0,
  };
}

function isBookingRuleDraftFieldVisible(
  draft: CourtBookingRuleDraft,
  field: keyof CourtBookingRuleDraft
) {
  const ruleType = stringifyValue(draft.rule_type);
  const openType = stringifyValue(draft.open_type);
  const openOrdinal = numberOrNull(draft.open_ordinal);

  if (
    field === "label" ||
    field === "eligibility" ||
    field === "rule_type" ||
    field === "sort_order"
  ) {
    return true;
  }

  if (!ruleType) return false;

  if (ruleType === "outdoor_open" || ruleType === "phone" || ruleType === "on_site" || ruleType === "irregular" || ruleType === "checking") {
    return false;
  }

  if (ruleType === "lottery") {
    return field === "lottery_desc";
  }

  if (ruleType === "rolling") {
    return field === "open_time" || field === "open_offset";
  }

  if (ruleType === "interval_weekly") {
    return (
      field === "open_day_of_week" ||
      field === "open_time" ||
      field === "open_offset" ||
      field === "interval_weeks" ||
      field === "anchor_date"
    );
  }

  if (ruleType === "monthly_relative") {
    return field === "open_time" || field === "open_offset" || field === "anchor_date";
  }

  if (ruleType === "fixed_schedule") {
    if (field === "open_type" || field === "open_time" || field === "open_offset") return true;
    if (field === "open_date_adjustment") return openType === "day" || openType === "week";
    if (field === "open_day_of_month") return openType === "day" || openType === "week";
    if (field === "open_day_of_week") return openType === "week";
    return false;
  }

  if (ruleType === "ordinal") {
    if (field === "open_type" || field === "open_ordinal" || field === "open_time") return true;
    if (field === "open_date_adjustment") return true;
    if (field === "open_day_of_week") return openType === "week" && openOrdinal !== -2;
    if (field === "open_offset") return true;
    return false;
  }

  return false;
}

const bookingRuleEligibilityOptions = [
  { label: "선택 안 함", value: "" },
  { label: "구민(resident)", value: "resident" },
  { label: "시민(citizen)", value: "citizen" },
  { label: "주민(inhabitant)", value: "inhabitant" },
  { label: "타지역(non_resident)", value: "non_resident" },
  { label: "전체(normal)", value: "normal" },
  { label: "없음(none)", value: "none" },
];

const bookingRuleTypeOptions = [
  { label: "선택 안 함", value: "" },
  { label: "고정 일정(fixed_schedule)", value: "fixed_schedule" },
  { label: "상시/롤링(rolling)", value: "rolling" },
  { label: "주기 반복(interval_weekly)", value: "interval_weekly" },
  { label: "다음 달 기준 역산(monthly_relative)", value: "monthly_relative" },
  { label: "추첨(lottery)", value: "lottery" },
  { label: "전화(phone)", value: "phone" },
  { label: "현장(on_site)", value: "on_site" },
  { label: "실외 개방", value: "outdoor_open" },
  { label: "비정기(irregular)", value: "irregular" },
  { label: "확인 필요(checking)", value: "checking" },
  { label: "순번제(ordinal)", value: "ordinal" },
];

const bookingRuleOpenTypeOptions = [
  { label: "선택 안 함", value: "" },
  { label: "일자(day)", value: "day" },
  { label: "요일(week)", value: "week" },
];

const bookingRuleOpenDateAdjustmentOptions = [
  { label: "보정 없음", value: "none" },
  { label: "주말이면 다음 평일", value: "next_weekday" },
];

const bookingRuleWeekdayOptions = [
  { label: "선택 안 함", value: "" },
  { label: "0(일요일)", value: "0" },
  { label: "1(월요일)", value: "1" },
  { label: "2(화요일)", value: "2" },
  { label: "3(수요일)", value: "3" },
  { label: "4(목요일)", value: "4" },
  { label: "5(금요일)", value: "5" },
  { label: "6(토요일)", value: "6" },
];

const bookingRuleOrdinalOptions = [
  { label: "선택 안 함", value: "" },
  { label: "1(첫 번째 주)", value: "1" },
  { label: "2(두 번째 주)", value: "2" },
  { label: "3(세 번째 주)", value: "3" },
  { label: "4(네 번째 주)", value: "4" },
  { label: "-1(마지막 주)", value: "-1" },
  { label: "-2(첫 번째 영업일)", value: "-2" },
];

function RuleDraftTextInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: unknown;
  onChange: (value: string) => void;
  type?: "text" | "number" | "time" | "tel";
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-xs text-[#a7a7a7]">{label}</span>
      <input
        type={type}
        value={type === "time" ? toTimeInputValue(stringifyValue(value)) : stringifyValue(value)}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
      />
    </label>
  );
}

function RuleDraftSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: unknown;
  options: Array<{ label: string; value: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-xs text-[#a7a7a7]">{label}</span>
      <select
        value={stringifyValue(value)}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
      >
        {options.map((option) => (
          <option key={option.value || "empty"} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function BookingRulesEditor({
  courtId,
  rules,
  draft,
  editingRuleId,
  isSavingRule,
  isFindingSeoulLinks,
  onStartCreate,
  onStartEdit,
  onDelete,
  onCancel,
  onSave,
  onChange,
  onFindSeoulLinks,
}: {
  courtId: string | null | undefined;
  rules: CourtBookingRule[] | null | undefined;
  draft: CourtBookingRuleDraft | null;
  editingRuleId: string | null;
  isSavingRule: boolean;
  isFindingSeoulLinks: boolean;
  onStartCreate: () => void;
  onStartEdit: (rule: CourtBookingRule) => void;
  onDelete: (rule: CourtBookingRule) => void;
  onCancel: () => void;
  onSave: () => void;
  onChange: (key: keyof CourtBookingRuleDraft, value: unknown) => void;
  onFindSeoulLinks: () => void;
}) {
  const sortedRules = sortBookingRules(rules);
  const draftForm = draft ? (
    <div className="rounded-lg border border-[#335c43] bg-black p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-white">
          {editingRuleId ? "예약 규칙 수정" : "예약 규칙 추가"}
        </h4>
        <label className="flex items-center gap-2 text-xs text-[#cfcfcf]">
          <input
            type="checkbox"
            checked={draft.is_active !== false}
            onChange={(event) => onChange("is_active", event.target.checked)}
            className="custom-checkbox"
          />
          활성화
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <RuleDraftTextInput
          label="레이블"
          value={draft.label}
          onChange={(value) => onChange("label", value)}
          placeholder="예: 구민, 전체, 추첨"
        />
        <RuleDraftSelect
          label="자격"
          value={draft.eligibility}
          options={bookingRuleEligibilityOptions}
          onChange={(value) => onChange("eligibility", value)}
        />
        <RuleDraftSelect
          label="예약 규칙"
          value={draft.rule_type}
          options={bookingRuleTypeOptions}
          onChange={(value) => onChange("rule_type", value)}
        />
        <RuleDraftTextInput
          label="추가 대상 조건（선택）"
          value={draft.target_condition}
          onChange={(value) => onChange("target_condition", value)}
          placeholder="예: 3인 이상 팀, 연합회 소속 클럽"
        />
        <p className="text-xs leading-relaxed text-[#A7A7A7] md:col-span-2">
          자격 옆에 표시되는 조건입니다. 조건이 없으면 비워두세요. 정렬 순서는 배치에만 사용하며 차수를 자동 생성하지 않습니다.
        </p>
        {isBookingRuleDraftFieldVisible(draft, "open_type") ? (
          <RuleDraftSelect
            label="오픈 타입"
            value={draft.open_type}
            options={bookingRuleOpenTypeOptions}
            onChange={(value) => onChange("open_type", value)}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_day_of_month") ? (
          <RuleDraftTextInput
            value={draft.open_day_of_month}
            type="number"
            onChange={(value) => onChange("open_day_of_month", value)}
            label={stringifyValue(draft.open_type) === "week" ? "월 오픈 주차" : "오픈 일자"}
            placeholder={stringifyValue(draft.open_type) === "week" ? "예: 3 또는 -1" : "예: 13"}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_day_of_week") ? (
          <RuleDraftSelect
            label="오픈 요일"
            value={draft.open_day_of_week}
            options={bookingRuleWeekdayOptions}
            onChange={(value) => onChange("open_day_of_week", value)}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_ordinal") ? (
          <RuleDraftSelect
            label="예약 오픈 주차"
            value={draft.open_ordinal}
            options={bookingRuleOrdinalOptions}
            onChange={(value) => onChange("open_ordinal", value)}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_time") ? (
          <RuleDraftTextInput
            label="오픈 시간"
            value={draft.open_time}
            type="time"
            onChange={(value) => onChange("open_time", value)}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_offset") ? (
          <RuleDraftTextInput
            label={
              stringifyValue(draft.rule_type) === "monthly_relative"
                ? "다음 달 1일 전 일수"
                : "오픈되는 범위"
            }
            value={draft.open_offset}
            type={stringifyValue(draft.rule_type) === "monthly_relative" ? "number" : "text"}
            onChange={(value) => onChange("open_offset", value)}
            placeholder={
              stringifyValue(draft.rule_type) === "rolling"
                ? "예: 30"
                : stringifyValue(draft.rule_type) === "interval_weekly"
                  ? "예: 다음 2주"
                  : stringifyValue(draft.rule_type) === "monthly_relative"
                    ? "예: 7"
                  : "예: 다음달 또는 당월"
            }
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "open_date_adjustment") ? (
          <RuleDraftSelect
            label="오픈일 보정"
            value={draft.open_date_adjustment}
            options={bookingRuleOpenDateAdjustmentOptions}
            onChange={(value) => onChange("open_date_adjustment", value)}
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "interval_weeks") ? (
          <RuleDraftTextInput
            label="반복 주기(주)"
            value={draft.interval_weeks}
            type="number"
            onChange={(value) => onChange("interval_weeks", value)}
            placeholder="예: 2"
          />
        ) : null}
        {isBookingRuleDraftFieldVisible(draft, "anchor_date") ? (
          <RuleDraftTextInput
            label={
              stringifyValue(draft.rule_type) === "monthly_relative"
                ? "적용 시작월"
                : "기준 오픈일"
            }
            value={draft.anchor_date}
            onChange={(value) => onChange("anchor_date", value)}
            placeholder={
              stringifyValue(draft.rule_type) === "monthly_relative"
                ? "예: 2022-09-01"
                : "예: 2026-08-15"
            }
          />
        ) : null}
        <RuleDraftTextInput
          label="정렬 순서"
          value={draft.sort_order}
          type="number"
          onChange={(value) => onChange("sort_order", value)}
        />
        <RuleDraftTextInput
          label="차수명（실제 차수 구분이 있을 때만）"
          value={draft.booking_round_label}
          onChange={(value) => onChange("booking_round_label", value)}
          placeholder="예: 1차 예약"
        />
        <RuleDraftTextInput
          label="예약 대상 기간"
          value={draft.usage_period_label}
          onChange={(value) => onChange("usage_period_label", value)}
          placeholder="예: 1일~15일 이용분"
        />
        <div className="md:col-span-2">
          <RuleDraftTextInput
            label={stringifyValue(draft.rule_type) === "phone" ? "예약 번호" : "규칙별 예약 링크"}
            value={draft.reservation_url}
            type={stringifyValue(draft.rule_type) === "phone" ? "tel" : "text"}
            onChange={(value) => onChange("reservation_url", value)}
            placeholder={
              stringifyValue(draft.rule_type) === "phone"
                ? "예: 02-1234-5678"
                : "예: 서울시 1차 예약 페이지 URL"
            }
          />
        </div>
      </div>

      {isBookingRuleDraftFieldVisible(draft, "lottery_desc") ? (
        <label className="mt-3 flex flex-col gap-2">
          <span className="text-xs text-[#a7a7a7]">추첨 방식</span>
          <textarea
            value={stringifyValue(draft.lottery_desc)}
            onChange={(event) => onChange("lottery_desc", event.target.value)}
            className="min-h-[76px] w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
            placeholder="추첨 방식 설명"
          />
        </label>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSavingRule}
          className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-4 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:opacity-60"
        >
          취소
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSavingRule}
          className="rounded-lg bg-[#4ade80] px-4 py-2 text-sm font-semibold text-black hover:bg-[#3fcf6f] disabled:opacity-60"
        >
          {isSavingRule ? "저장 중..." : "규칙 저장"}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[#2f2f2f] bg-[#101010] p-3">
      <div className="flex items-start justify-between gap-3 border-b border-[#2f2f2f] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#4ade80]">새 예약 규칙 관리</h3>
          <p className="mt-1 text-xs text-[#8c8c8c]">
            court_booking_rules에 들어가는 규칙을 직접 추가, 수정, 삭제합니다.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onFindSeoulLinks}
            disabled={isFindingSeoulLinks}
            className="rounded-lg border border-[#335c43] bg-black px-3 py-2 text-xs font-semibold text-[#86efac] hover:bg-[#101b14] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isFindingSeoulLinks ? "찾는 중..." : "서울시 예약 링크 찾기"}
          </button>
          <button
            type="button"
            onClick={onStartCreate}
            disabled={Boolean(draft)}
            className="rounded-lg bg-[#4ade80] px-3 py-2 text-xs font-semibold text-black hover:bg-[#3fcf6f] disabled:cursor-not-allowed disabled:opacity-50"
          >
            규칙 추가
          </button>
        </div>
      </div>

      {!courtId ? (
        <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
          새 테니스장을 저장하기 전에도 예약 규칙을 미리 추가할 수 있습니다.
        </p>
      ) : null}

      {sortedRules.length > 0 ? (
        <div className="grid gap-2">
          {sortedRules.map((rule) => (
            <div key={rule.id} className="grid gap-2">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-black p-3 ${
                  rule.is_active ? "border-[#2f2f2f]" : "border-[#4a2f2f] opacity-60"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#12351f] px-2 py-1 text-xs font-semibold text-[#86efac]">
                      {formatRuleEligibility(rule.eligibility)}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {formatRuleDisplayText(rule.label) || "예약 규칙"}
                    </span>
                    {rule.target_condition ? <span className="text-xs text-[#CFCFCF]">{rule.target_condition}</span> : null}
                  </div>
                  <p className="mt-2 text-xs text-[#a7a7a7]">
                    {[
                      formatRuleType(rule.rule_type),
                      formatRuleOpenType(rule.open_type),
                      formatRuleDayOfMonth(rule.open_day_of_month),
                      formatRuleWeekday(rule.open_day_of_week),
                      formatRuleTime(rule.open_time),
                      rule.open_date_adjustment === "next_weekday"
                        ? formatRuleOpenDateAdjustment(rule.open_date_adjustment)
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {rule.booking_round_label || rule.usage_period_label || rule.reservation_url ? (
                    <p className="mt-1 text-xs text-[#8c8c8c]">
                      {[
                        rule.booking_round_label,
                        rule.usage_period_label,
                        rule.reservation_url
                          ? rule.rule_type === "phone"
                            ? "예약 번호 있음"
                            : "규칙별 링크 있음"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onStartEdit(rule)}
                    disabled={Boolean(draft)}
                    className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-xs font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(rule)}
                    disabled={isSavingRule}
                    className="rounded-lg border border-[#6b2d2d] bg-[#261313] px-3 py-2 text-xs font-medium text-[#ffb3b3] hover:bg-[#341818] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    삭제
                  </button>
                </div>
              </div>
              {editingRuleId === rule.id ? draftForm : null}
            </div>
          ))}
        </div>
      ) : courtId ? (
        <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
          아직 등록된 예약 규칙이 없습니다.
        </p>
      ) : null}

      {draft && !editingRuleId ? draftForm : null}
    </section>
  );
}

function CourtFeesEditor({
  showVariants = false,
  rules,
  fees,
  onAdd,
  onChange,
  onFreeChange,
  onLightingFeeSeparateChange,
  onDelete,
}: {
  showVariants?: boolean;
  rules: CourtBookingRule[] | null | undefined;
  fees: CourtFeeDraft[];
  onAdd: () => void;
  onChange: (feeId: string, key: CourtFeeTextField, value: string) => void;
  onFreeChange: (feeId: string, checked: boolean) => void;
  onLightingFeeSeparateChange: (feeId: string, checked: boolean) => void;
  onDelete: (feeId: string) => void;
}) {
  const sortedRules = sortBookingRules(rules);
  const selectedRuleIds = new Set(fees.map((fee) => fee.bookingRuleId).filter(Boolean));
  const canAdd = sortedRules.some((rule) => !selectedRuleIds.has(rule.id));

  function ruleOptionLabel(rule: CourtBookingRule) {
    const label = formatRuleDisplayText(rule.label) || "예약 규칙";
    return `${label} · ${formatRuleEligibility(rule.eligibility)}`;
  }

  return (
    <section className="mt-3 flex flex-col gap-3 rounded-lg border border-[#2f2f2f] bg-[#101010] p-3">
      <div className="flex items-start justify-between gap-3 border-b border-[#2f2f2f] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#4ade80]">요금 정보</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#8c8c8c]">
            예약 규칙마다 무료 여부, 기준 시간, 실외·실내의 평일/주말 요금을 입력합니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd}
          className="shrink-0 rounded-lg bg-[#4ade80] px-3 py-2 text-xs font-semibold text-black hover:bg-[#3fcf6f] disabled:cursor-not-allowed disabled:opacity-40"
        >
          요금 추가
        </button>
      </div>

      {sortedRules.length === 0 ? (
        <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
          요금을 연결하려면 예약 규칙을 먼저 추가해 주세요.
        </p>
      ) : fees.length === 0 ? (
        <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
          등록된 요금 정보가 없습니다. ‘요금 추가’를 눌러 예약 규칙별 요금을 입력해 주세요.
        </p>
      ) : (
        <div className="grid gap-3">
          {fees.map((fee) => (
            <div
              key={fee.id}
              className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-black p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <label className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="text-xs text-[#a7a7a7]">연결할 예약 규칙</span>
                  <select
                    value={fee.bookingRuleId}
                    onChange={(event) => onChange(fee.id, "bookingRuleId", event.target.value)}
                    className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-[#111] px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                  >
                    {sortedRules.map((rule) => {
                      const isUsedByAnotherFee = fees.some(
                        (candidate) =>
                          candidate.id !== fee.id && candidate.bookingRuleId === rule.id
                      );
                      return (
                        <option key={rule.id} value={rule.id} disabled={isUsedByAnotherFee}>
                          {ruleOptionLabel(rule)}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => onDelete(fee.id)}
                  className="mt-6 shrink-0 rounded-lg border border-[#6b2d2d] bg-[#261313] px-3 py-2 text-xs font-medium text-[#ffb3b3] hover:bg-[#341818]"
                >
                  삭제
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#2f2f2f] bg-[#111] px-3 py-2 text-sm text-white">
                  <input
                    type="checkbox"
                    checked={fee.isFree}
                    onChange={(event) => onFreeChange(fee.id, event.target.checked)}
                    className="h-4 w-4 accent-[#4ade80]"
                  />
                  <span>무료 이용</span>
                </label>
                <label className="flex items-center gap-3 rounded-lg border border-[#2f2f2f] bg-[#111] px-3 py-2">
                  <span className="shrink-0 text-xs text-[#a7a7a7]">요금 기준</span>
                  <select
                    value={fee.priceBasisHours}
                    onChange={(event) =>
                      onChange(fee.id, "priceBasisHours", event.target.value)
                    }
                    className="min-w-0 flex-1 rounded-md border border-[#3c3c3c] bg-black px-3 py-1.5 text-sm text-white outline-none focus:border-[#4ade80]"
                  >
                    <option value="1">1시간</option>
                    <option value="2">2시간</option>
                    <option value="3">3시간</option>
                  </select>
                </label>
              </div>

              {!fee.isFree ? (
                <>
                  {showVariants ? <FeePriceVariantsEditor value={fee.priceVariantsJson} onChange={value => onChange(fee.id, "priceVariantsJson", value)} /> : null}
                  {[
                    {
                      title: "실외 코트",
                      fields: [
                        { key: "outdoorWeekdayPrice" as const, label: "평일 요금" },
                        { key: "outdoorWeekendPrice" as const, label: "주말·공휴일 요금" },
                      ],
                    },
                    {
                      title: "실내 코트",
                      fields: [
                        { key: "indoorWeekdayPrice" as const, label: "평일 요금" },
                        { key: "indoorWeekendPrice" as const, label: "주말·공휴일 요금" },
                      ],
                    },
                  ].map((group) => (
                    <fieldset
                      key={group.title}
                      className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-[#111] p-3"
                    >
                      <legend className="px-1 text-xs font-semibold text-white">{group.title}</legend>
                      <div className="grid gap-3 md:grid-cols-2">
                        {group.fields.map((field) => (
                          <label key={field.key} className="flex flex-col gap-2">
                            <span className="text-xs text-[#a7a7a7]">{field.label}</span>
                            <span className="relative block">
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9,]*"
                                value={formatPriceInput(fee[field.key])}
                                onChange={(event) =>
                                  onChange(
                                    fee.id,
                                    field.key,
                                    event.target.value.replace(/[^0-9]/g, "")
                                  )
                                }
                                placeholder="예: 10,000"
                                aria-label={`${group.title} ${field.label} (원)`}
                                className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black py-2 pl-3 pr-9 text-sm text-white outline-none focus:border-[#4ade80]"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[#a7a7a7]">
                                원
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ))}

                  <fieldset className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-[#111] p-3">
                    <legend className="px-1 text-xs font-semibold text-white">조명비</legend>
                    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-white">
                      <input
                        type="checkbox"
                        checked={Boolean(fee.lightingFeeSeparate)}
                        onChange={(event) =>
                          onLightingFeeSeparateChange(fee.id, event.target.checked)
                        }
                        className="h-4 w-4 accent-[#4ade80]"
                      />
                      <span>조명비 별도</span>
                    </label>

                    {fee.lightingFeeSeparate ? (
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="flex flex-col gap-2">
                          <span className="text-xs text-[#a7a7a7]">조명비 금액</span>
                          <span className="relative block">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9,]*"
                              value={formatPriceInput(fee.lightingFeeAmount)}
                              onChange={(event) =>
                                onChange(
                                  fee.id,
                                  "lightingFeeAmount",
                                  event.target.value.replace(/[^0-9]/g, "")
                                )
                              }
                              placeholder="예: 5,000"
                              aria-label="조명비 금액 (원)"
                              className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black py-2 pl-3 pr-9 text-sm text-white outline-none focus:border-[#4ade80]"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[#a7a7a7]">
                              원
                            </span>
                          </span>
                        </label>
                        <label className="flex flex-col gap-2">
                          <span className="text-xs text-[#a7a7a7]">조명비 기준</span>
                          <select
                            value={fee.lightingFeeBasisHours}
                            onChange={(event) =>
                              onChange(fee.id, "lightingFeeBasisHours", event.target.value)
                            }
                            className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                          >
                            <option value="1">1시간</option>
                            <option value="2">2시간</option>
                            <option value="3">3시간</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-2">
                          <span className="text-xs text-[#a7a7a7]">적용 시작 시간 (선택)</span>
                          <input
                            type="time"
                            value={fee.lightingStartTime}
                            onChange={(event) =>
                              onChange(fee.id, "lightingStartTime", event.target.value)
                            }
                            className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                          />
                        </label>
                      </div>
                    ) : null}
                    {fee.lightingFeeSeparate && fee.lightingFeeAmount === "" ? (
                      <p className="text-xs text-[#8c8c8c]">
                        금액이 아직 확인되지 않았다면 비워둔 채 ‘조명비 별도’만 표시할 수 있습니다.
                      </p>
                    ) : null}
                  </fieldset>
                </>
              ) : (
                <p className="rounded-lg border border-[#24452f] bg-[#102117] px-3 py-3 text-sm text-[#86efac]">
                  무료 이용으로 표시되며 금액은 저장하지 않습니다.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function BookingRulesPreview({ rules }: { rules: CourtBookingRule[] | null | undefined }) {
  const sortedRules = sortBookingRules(rules);

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[#2f2f2f] bg-[#101010] p-3">
      <div className="flex items-start justify-between gap-3 border-b border-[#2f2f2f] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#4ade80]">새 예약 규칙 테이블 미리보기</h3>
          <p className="mt-1 text-xs text-[#8c8c8c]">
            court_booking_rules에서 읽어온 값입니다. 현재는 비교/검증용이며 사용자 화면 계산에는 적용하지 않습니다.
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-[#1c1c1c] px-2 py-1 text-xs text-[#a7a7a7]">
          {sortedRules.length}개
        </span>
      </div>

      {sortedRules.length === 0 ? (
        <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
          이 테니스장에 연결된 새 예약 규칙이 없습니다.
        </p>
      ) : (
        <div className="grid gap-2">
          {sortedRules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-lg border bg-black p-3 ${
                rule.is_active ? "border-[#2f2f2f]" : "border-[#4a2f2f] opacity-60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#12351f] px-2 py-1 text-xs font-semibold text-[#86efac]">
                    {formatRuleEligibility(rule.eligibility)}
                  </span>
                  <span className="text-sm font-semibold text-white">
                    {formatRuleDisplayText(rule.label) || "예약 규칙"}
                  </span>
                </div>
                <span className="text-xs text-[#777]">sort {rule.sort_order}</span>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-3">
                <div>
                  <dt className="text-[#777]">규칙</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleType(rule.rule_type)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈 타입</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleOpenType(rule.open_type)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈 일자</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleDayOfMonth(rule.open_day_of_month)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈 요일</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleWeekday(rule.open_day_of_week)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈 주차</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleOrdinal(rule.open_ordinal)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈 시간</dt>
                  <dd className="mt-1 text-[#cfcfcf]">{formatRuleTime(rule.open_time)}</dd>
                </div>
                <div>
                  <dt className="text-[#777]">오픈일 보정</dt>
                  <dd className="mt-1 text-[#cfcfcf]">
                    {formatRuleOpenDateAdjustment(rule.open_date_adjustment)}
                  </dd>
                </div>
              </dl>

              {rule.open_offset || rule.interval_weeks || rule.anchor_date || rule.lottery_desc ? (
                <div className="mt-3 grid gap-2 text-xs">
                  {rule.open_offset ? (
                    <p className="text-[#a7a7a7]">
                      <span className="text-[#777]">오픈되는 범위</span> {rule.open_offset}
                    </p>
                  ) : null}
                  {rule.interval_weeks ? (
                    <p className="text-[#a7a7a7]">
                      <span className="text-[#777]">반복 주기</span> {rule.interval_weeks}주
                    </p>
                  ) : null}
                  {rule.anchor_date ? (
                    <p className="text-[#a7a7a7]">
                      <span className="text-[#777]">기준 오픈일</span> {rule.anchor_date}
                    </p>
                  ) : null}
                  {rule.lottery_desc ? (
                    <p className="text-[#a7a7a7]">
                      <span className="text-[#777]">추첨 방식</span> {rule.lottery_desc}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type BookingOpenComparisonItem = {
  key: string;
  label: string;
  result: NextOpenResult | null;
};

function isNormalRule(rule: CourtBookingRule) {
  return rule.eligibility === "normal" || rule.eligibility === "none";
}

function buildCourtFromBookingRule(baseCourt: Court, rule: CourtBookingRule): Court {
  const isNormal = isNormalRule(rule);

  return {
    ...baseCourt,
    booking_rule_type: rule.rule_type,
    booking_open_type: rule.open_type,
    booking_lottery_desc: rule.lottery_desc,
    booking_eligibility_first: isNormal ? null : rule.eligibility,
    booking_eligibility_second: isNormal ? rule.eligibility : null,
    booking_open_day_owner: isNormal ? null : rule.open_day_of_month,
    booking_open_time_owner: isNormal ? null : rule.open_time,
    booking_open_day_normal: isNormal ? rule.open_day_of_month : null,
    booking_open_time_normal: isNormal ? rule.open_time : null,
    booking_open_day_of_month:
      rule.rule_type === "fixed_schedule" && rule.open_type === "week"
        ? rule.open_day_of_month
        : baseCourt.booking_open_day_of_month,
    booking_open_day_of_week: rule.open_day_of_week,
    booking_open_ordinal: rule.open_ordinal,
    booking_open_offset: rule.open_offset,
  };
}

function formatComparisonOpen(result: NextOpenResult | null) {
  if (!result) return "계산 불가";
  return `${result.dateLabel} ${result.timeLabel}`;
}

function formatRuleCardText(rule: CourtBookingRule) {
  if (rule.rule_type === "phone") return "전화 예약";
  if (rule.rule_type === "outdoor_open") return "실외 개방";
  if (rule.rule_type === "on_site") return "현장 예약";
  if (rule.rule_type === "irregular") return "비정기 예약";
  if (rule.rule_type === "checking") return "예약 정보 확인 중";

  if (rule.rule_type === "lottery") {
    return rule.lottery_desc?.trim() || "추첨 방식 확인 필요";
  }

  if (rule.rule_type === "rolling") {
    const time = formatTime(rule.open_time);
    const offset = rule.open_offset?.trim();
    const openText = [time, offset ? `+${offset}일` : ""].filter(Boolean).join(", ");
    return openText ? `매일 ${openText} 예약 오픈` : "상시 예약";
  }

  if (rule.rule_type === "interval_weekly") {
    const interval =
      typeof rule.interval_weeks === "number" && rule.interval_weeks > 1
        ? `${rule.interval_weeks}주마다`
        : "매주";
    const weekday = formatRuleWeekday(rule.open_day_of_week);
    const time = formatTime(rule.open_time);
    const offset = rule.open_offset?.trim();
    const openText = [interval, weekday !== "-" ? weekday : "", time].filter(Boolean).join(" ");
    return `${openText}${offset ? `, ${offset}` : ""} 예약 오픈`.trim();
  }

  if (rule.rule_type === "monthly_relative") {
    const daysBefore = rule.open_offset?.trim();
    const time = formatTime(rule.open_time);
    return `다음 달 ${daysBefore ? `${daysBefore}일 전` : "이전"}${time ? `, ${time}` : ""} 예약 오픈`;
  }

  const adjustmentText = rule.open_date_adjustment === "next_weekday" ? " (주말이면 다음 평일)" : "";
  const time = formatTime(rule.open_time);
  const offset = rule.open_offset?.trim();

  if (rule.rule_type === "ordinal") {
    const ordinal = formatRuleOrdinal(rule.open_ordinal);
    const weekday = formatRuleWeekday(rule.open_day_of_week);
    const parts = [ordinal !== "-" ? ordinal : "", weekday !== "-" ? weekday : ""].filter(Boolean).join(" ");
    return [parts, time].filter(Boolean).join(" ") + `${offset ? `, ${offset}` : ""} 예약 오픈${adjustmentText}`;
  }

  if (rule.open_type === "week") {
    const week = formatRuleWeekOfMonth(rule.open_day_of_month);
    const weekday = formatRuleWeekday(rule.open_day_of_week);
    const parts = [week !== "-" ? week : "", weekday !== "-" ? weekday : ""]
      .filter(Boolean)
      .join(" ");
    return [parts, time].filter(Boolean).join(" ") + `${offset ? `, ${offset}` : ""} 예약 오픈${adjustmentText}`;
  }

  const day = formatRuleDayOfMonth(rule.open_day_of_month);
  const openText = [day, time].filter(Boolean).join(" ");
  return `${openText}${offset ? `, ${offset}` : ""} 예약 오픈${adjustmentText}`.trim();
}

function groupRulesByOpenText(rules: CourtBookingRule[]) {
  const groups = new Map<string, CourtBookingRule[]>();

  for (const rule of rules) {
    const text = formatRuleCardText(rule);
    const current = groups.get(text) ?? [];
    current.push(rule);
    groups.set(text, current);
  }

  return Array.from(groups.entries()).map(([text, groupedRules]) => ({
    text,
    rules: groupedRules,
  }));
}

function BookingRulesCardBlock({
  rules,
  mode = "full",
  detailHref,
}: {
  rules: CourtBookingRule[];
  mode?: RulePreviewMode;
  detailHref?: string;
}) {
  if (rules.length === 0) {
    return <p className="font-semibold text-[#a7a7a7]">등록된 새 예약 규칙이 없습니다.</p>;
  }

  const isPhoneOnly = rules.every((rule) => rule.rule_type === "phone");

  if (isPhoneOnly) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-base font-semibold text-[#A7A7A7]">전화 예약</span>
      </div>
    );
  }

  if (mode === "grouped") {
    return (
      <div className="grid gap-2">
        {groupRulesByOpenText(rules).map((group) => (
          <div key={group.text} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="flex flex-wrap gap-1">
              {group.rules.map((rule) => (
                <span
                  key={rule.id}
                  className="rounded bg-[#12351f] px-1.5 py-0.5 text-xs font-bold text-[#6FCF97]"
                >
                  {getBookingRuleTargetText(rule)}
                </span>
              ))}
            </span>
            <span className="text-sm font-semibold text-white">{group.text}</span>
          </div>
        ))}
      </div>
    );
  }

  if (mode === "compact") {
    const visibleRules = rules.slice(0, 2);
    const hiddenCount = Math.max(rules.length - visibleRules.length, 0);

    return (
      <div className="grid gap-2">
        <p className="text-xs font-semibold text-[#a7a7a7]">
          예약 오픈 정보 {rules.length}개
        </p>
        {visibleRules.map((rule) => (
          <div key={rule.id} className="flex min-w-0 items-baseline gap-2">
            <span className="max-w-full shrink-0 break-keep text-sm font-bold text-[#6FCF97]">
              {getBookingRuleTargetText(rule)} :
            </span>
            <span className="min-w-0 truncate text-sm font-semibold text-white">
              {formatRuleCardText(rule)}
            </span>
          </div>
        ))}
        {hiddenCount > 0 ? (
          detailHref ? (
            <a
              href={detailHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-xs font-semibold text-[#a7a7a7] underline decoration-[#5f5f5f] underline-offset-4 transition-colors hover:text-white"
            >
              +{hiddenCount} 상세페이지에서 확인
            </a>
          ) : (
            <span className="text-xs font-semibold text-[#a7a7a7]">
              +{hiddenCount} 상세페이지에서 확인
            </span>
          )
        ) : null}
      </div>
    );
  }

  return (
    <>
      {rules.map((rule) => (
        <p key={rule.id} className="break-words text-sm font-bold text-white">
          <span className="text-[#6FCF97]">
            {getBookingRuleTargetText(rule)} :{" "}
          </span>
          <span className="font-semibold text-white">{formatRuleCardText(rule)}</span>
        </p>
      ))}
    </>
  );
}

function RuleBasedAdminPreviewContent({
  court,
  previewMode = "compact",
}: {
  court: Court;
  previewMode?: RulePreviewMode;
}) {
  if (court.booking_rule_type === "outdoor_open") return <CheckingContent court={court} />;
  const rules = sortBookingRules(court.court_booking_rules).filter((rule) => rule.is_active);
  const isPhoneReservation = isPhoneReservationCourt(court);
  const phoneRule = rules.find((rule) => rule.rule_type === "phone");
  const phoneHref = getPhoneReservationHref(court, phoneRule);
  const detailHref =
    court.slug || court.id !== "admin-preview" ? getCourtDetailPath(court) : undefined;

  return (
    <>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-xl font-semibold text-white">
          {court.basic_court_name ?? "(이름 없음)"}
        </span>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#2C2C2C] text-[#6FCF97]">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M6 3.75A2.25 2.25 0 0 1 8.25 1.5h7.5A2.25 2.25 0 0 1 18 3.75v17.1a.75.75 0 0 1-1.2.6L12 17.85l-4.8 3.6a.75.75 0 0 1-1.2-.6V3.75Z" />
          </svg>
        </div>
      </div>

      <div className="my-2 flex h-[112px] flex-col justify-center gap-2 rounded-md bg-[#2C2C2C] px-3 py-3.5 text-sm">
        {court.sport_type === "futsal" ? <BookingRulesCompactContent court={court} /> : <BookingRulesCardBlock rules={rules} mode={previewMode} detailHref={detailHref} />}
      </div>

      {court.basic_address ? (
        <div className="flex min-w-0 items-center gap-0.5">
          <Image
            src="/icon/icon_map.svg"
            alt="지도"
            width={16}
            height={16}
            className="shrink-0"
          />
          <span className="mr-2 truncate text-sm font-light text-[#B0B0B0]">
            {court.basic_address}
          </span>
          <span className="shrink-0 text-sm font-light text-[#B0B0B0] underline">위치보기</span>
        </div>
      ) : null}

      <table className="w-full table-fixed">
        <thead>
          <tr>
            <th className={th}>구분</th>
            <th className={th}>실내</th>
            <th className={th}>실외</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={tdIcon}>
              <div className="flex justify-center">
                <Image src="/icon/icon_hard_court.svg" alt="하드코트" width={20} height={36} />
              </div>
            </td>
            <td className={td}>{fmt(court.court_count_hard_indoor)}</td>
            <td className={td}>{fmt(court.court_count_hard_outdoor)}</td>
          </tr>
          <tr>
            <td className={tdIcon}>
              <div className="flex justify-center">
                <Image src="/icon/icon_grass_court.svg" alt="잔디코트" width={20} height={36} />
              </div>
            </td>
            <td className={td}>{fmt(court.court_count_grass_indoor)}</td>
            <td className={td}>{fmt(court.court_count_grass_outdoor)}</td>
          </tr>
          <tr>
            <td className={tdIcon}>
              <div className="flex justify-center">
                <Image src="/icon/icon_clay_court.svg" alt="클레이코트" width={20} height={36} />
              </div>
            </td>
            <td className={td}>{fmt(court.court_count_clay_indoor)}</td>
            <td className={td}>{fmt(court.court_count_clay_outdoor)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-3 flex gap-2 text-sm">
        <div className="flex flex-1 items-center justify-center rounded bg-[#222222] px-3 py-2.5 font-normal text-white">
          상세보기
        </div>
        {isPhoneReservation && phoneHref ? (
          <div className="flex flex-1 items-center justify-center rounded bg-[#2C8B56] px-3 py-2.5 font-normal text-white">
            전화하기
          </div>
        ) : court.booking_site_link ? (
          <div className="flex flex-1 items-center justify-center rounded bg-[#2C8B56] px-3 py-2.5 font-normal text-white">
            예약하러가기
          </div>
        ) : null}
      </div>
    </>
  );
}

function BookingOpenComparison({ form }: { form: CourtForm }) {
  if (!form.id) {
    return (
      <section className="flex flex-col gap-3 rounded-lg border border-[#2f2f2f] bg-[#101010] p-3">
        <h3 className="text-sm font-semibold text-[#4ade80]">예약 오픈일 계산 비교</h3>
        <p className="text-sm text-[#a7a7a7]">
          저장된 테니스장을 선택하면 기존 컬럼과 새 예약 규칙 테이블의 계산 결과를 비교합니다.
        </p>
      </section>
    );
  }

  const court = toPreviewCourt(form);
  const priorityLabel = getPriorityBookingLabel(court);
  const oldItems: BookingOpenComparisonItem[] = [
    priorityLabel
      ? {
          key: "old-priority",
          label: priorityLabel,
          result: getNextOwnerBookingOpen(court),
        }
      : null,
    {
      key: "old-normal",
      label: "전체",
      result: getNextNormalBookingOpen(court),
    },
  ].filter((item): item is BookingOpenComparisonItem => Boolean(item && item.result));

  const newItems: BookingOpenComparisonItem[] = sortBookingRules(form.court_booking_rules)
    .filter((rule) => rule.is_active)
    .map((rule) => {
      const ruleCourt = buildCourtFromBookingRule(court, rule);
      const result = isNormalRule(rule)
        ? getNextNormalBookingOpen(ruleCourt)
        : getNextOwnerBookingOpen(ruleCourt);

      return {
        key: rule.id,
        label: formatRuleDisplayText(rule.label) || formatRuleEligibility(rule.eligibility),
        result,
      };
    });

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[#2f2f2f] bg-[#101010] p-3">
      <div className="border-b border-[#2f2f2f] pb-2">
        <h3 className="text-sm font-semibold text-[#4ade80]">예약 오픈일 계산 비교</h3>
        <p className="mt-1 text-xs text-[#8c8c8c]">
          기존 booking_* 계산과 새 court_booking_rules 계산을 나란히 확인합니다.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
          <h4 className="text-xs font-semibold text-[#cfcfcf]">기존 booking_* 기준</h4>
          <div className="mt-3 grid gap-2">
            {oldItems.length === 0 ? (
              <p className="text-sm text-[#777]">계산 가능한 예약 오픈일이 없습니다.</p>
            ) : (
              oldItems.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="shrink-0 rounded-md bg-[#202020] px-2 py-1 text-xs text-[#86efac]">
                    {item.label}
                  </span>
                  <span className="text-right font-medium text-white">
                    {formatComparisonOpen(item.result)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
          <h4 className="text-xs font-semibold text-[#cfcfcf]">새 court_booking_rules 기준</h4>
          <div className="mt-3 grid gap-2">
            {newItems.length === 0 ? (
              <p className="text-sm text-[#777]">계산 가능한 새 예약 규칙이 없습니다.</p>
            ) : (
              newItems.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="shrink-0 rounded-md bg-[#202020] px-2 py-1 text-xs text-[#86efac]">
                    {item.label}
                  </span>
                  <span className="text-right font-medium text-white">
                    {formatComparisonOpen(item.result)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function toForm(court: Court): CourtForm {
  return { ...emptyForm, ...court };
}

function toPreviewCourt(form: CourtForm): Court {
  return {
    id: form.id ?? "admin-preview",
    sport_type: form.sport_type ?? "tennis",
    basic_court_name: form.basic_court_name ?? "(이름 없음)",
    slug: form.slug ?? null,
    basic_owner_type: form.basic_owner_type ?? null,
    basic_address: form.basic_address ?? null,
    basic_map_link: form.basic_map_link ?? null,
    basic_latitude: numberOrNull(form.basic_latitude),
    basic_longitude: numberOrNull(form.basic_longitude),
    basic_region: form.basic_region ?? null,
    basic_city: form.basic_city ?? null,
    time_of_use_same: form.time_of_use_same ?? null,
    basic_time_of_use_weekday_from: form.basic_time_of_use_weekday_from ?? null,
    basic_time_of_use_weekday_to: form.basic_time_of_use_weekday_to ?? null,
    basic_time_of_use_weekend_from: form.basic_time_of_use_weekend_from ?? null,
    basic_time_of_use_weekend_to: form.basic_time_of_use_weekend_to ?? null,
    use_or_not: form.use_or_not ?? null,
    court_count_hard_indoor: form.court_count_hard_indoor ?? null,
    court_count_hard_outdoor: form.court_count_hard_outdoor ?? null,
    court_count_grass_indoor: form.court_count_grass_indoor ?? null,
    court_count_grass_outdoor: form.court_count_grass_outdoor ?? null,
    court_count_clay_indoor: form.court_count_clay_indoor ?? null,
    court_count_clay_outdoor: form.court_count_clay_outdoor ?? null,
    booking_site_link: form.booking_site_link ?? null,
    booking_reception_time: form.booking_reception_time ?? null,
    booking_rule_type: form.booking_rule_type ?? null,
    booking_lottery_desc: form.booking_lottery_desc ?? null,
    booking_open_type: form.booking_open_type ?? null,
    booking_eligibility_first: form.booking_eligibility_first ?? null,
    booking_eligibility_second: form.booking_eligibility_second ?? null,
    booking_open_day_of_month: numberOrNull(form.booking_open_day_of_month),
    booking_open_day_of_week: numberOrNull(form.booking_open_day_of_week),
    booking_open_ordinal: numberOrNull(form.booking_open_ordinal),
    booking_open_day_owner: numberOrNull(form.booking_open_day_owner),
    booking_open_time_owner: form.booking_open_time_owner ?? null,
    booking_open_day_normal: numberOrNull(form.booking_open_day_normal),
    booking_open_time_normal: form.booking_open_time_normal ?? null,
    booking_normal_iscurrentmonth: form.booking_normal_iscurrentmonth ?? null,
    booking_open_time_local: form.booking_open_time_local ?? null,
    booking_open_offset: form.booking_open_offset ?? null,
    booking_online_reserve_possible: form.booking_online_reserve_possible ?? null,
    booking_holiday_week: form.booking_holiday_week ?? null,
    booking_today_booking_possible: form.booking_today_booking_possible ?? null,
    booking_booking_provide: form.booking_booking_provide ?? null,
    etc_desc: form.etc_desc ?? null,
    public_description: form.public_description ?? null,
    court_booking_rules: form.court_booking_rules ?? [],
    court_surface_counts: form.court_surface_counts ?? [],
  };
}

const ADMIN_DETAIL_PREVIEW_STORAGE_PREFIX = "courtskorea:admin-detail-preview:";

function AdminCourtPreviewCard({ form }: { form: CourtForm }) {
  const court = toPreviewCourt(form);
  const hasNewBookingRules = sortBookingRules(court.court_booking_rules).some((rule) => rule.is_active);

  const content =
    court.booking_rule_type === "outdoor_open" ? (
      <CheckingContent court={court} />
    ) : hasNewBookingRules ? (
      <RuleBasedAdminPreviewContent court={court} previewMode="compact" />
    ) : court.booking_rule_type === "rolling" ? (
      <RollingContent court={court} />
    ) : court.booking_rule_type === "ordinal" ? (
      <OrdinalContent court={court} />
    ) : court.booking_rule_type === "lottery" ? (
      <LotteryContent court={court} />
    ) : court.booking_rule_type === "phone" ? (
      <PhoneContent court={court} />
    ) : court.booking_rule_type === "on_site" ? (
      <OnSiteContent court={court} />
    ) : court.booking_rule_type === "irregular" ? (
      <IrregularContent court={court} />
    ) : court.booking_rule_type === "checking" ? (
      <CheckingContent court={court} />
    ) : (
      <FixedScheduleContent court={court} />
    );

  return (
    <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
      <div className="pointer-events-none">
        <div className={previewCardClass}>{content}</div>
      </div>
    </div>
  );
}

function AdminCourtPreviewTestCard({
  form,
  previewMode,
}: {
  form: CourtForm;
  previewMode: RulePreviewMode;
}) {
  const court = toPreviewCourt(form);

  return (
    <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
      <div className={previewCardClass}>
        <RuleBasedAdminPreviewContent court={court} previewMode={previewMode} />
      </div>
    </div>
  );
}

function normalizeForSave(form: CourtForm) {
  const payload: Record<string, unknown> = {};

  for (const field of fields) {
    const value = form[field.key];
    if (numberFieldKeys.has(field.key)) {
      const numberValue =
        value === "" || value === null || value === undefined
          ? courtCountFieldKeys.has(field.key)
            ? 0
            : null
          : Number(value);
      payload[field.key] =
        numberValue === null
          ? null
          : courtCountFieldKeys.has(field.key)
            ? Math.max(0, numberValue)
            : numberValue;
    } else {
      payload[field.key] = value === "" ? null : value ?? null;
    }
  }

  if (form.id) {
    payload.id = form.id;
  }

  for (const key of sourceFieldKeys) {
    if (key in form) {
      payload[key] = form[key] ?? null;
    }
  }

  if (form.sport_type === "futsal" || form.sport_type === "basketball") {
    for (const { key } of FUTSAL_ENVIRONMENT_FIELDS) payload[key] = form[key] ?? null;
  }
  payload.court_surface_counts = form.court_surface_counts ?? [];
  payload.court_amenities = amenityFormRows(form.court_amenities, form.sport_type);

  return payload;
}

export function AdminCourtManager() {
  const [courts, setCourts] = useState<Court[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedCourtIds, setCheckedCourtIds] = useState<string[]>([]);
  const [form, setForm] = useState<CourtForm>(emptyForm);
  const [blogLinks, setBlogLinks] = useState<CourtBlogLinkDraft[]>(createEmptyBlogLinks);
  const [blogSeenUrls, setBlogSeenUrls] = useState<string[]>([]);
  const [feeDrafts, setFeeDrafts] = useState<CourtFeeDraft[]>([]);
  const [ruleDraft, setRuleDraft] = useState<CourtBookingRuleDraft | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [query, setQuery] = useState("");
  const [sportFilter, setSportFilter] = useState<"all" | SportType>("all");
  const [sortKey, setSortKey] = useState<CourtSortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [isSyncingSeoulLinks, setIsSyncingSeoulLinks] = useState(false);
  const [isFetchingSeoulCandidate, setIsFetchingSeoulCandidate] = useState(false);
  const [isFindingSeoulRuleCandidates, setIsFindingSeoulRuleCandidates] = useState(false);
  const [isApplyingSeoulRuleCandidate, setIsApplyingSeoulRuleCandidate] = useState(false);
  const [seoulRuleCandidates, setSeoulRuleCandidates] = useState<SeoulRuleCandidate[]>([]);
  const [isSeoulRuleCandidateOpen, setIsSeoulRuleCandidateOpen] = useState(false);
  const [isFetchingBlogs, setIsFetchingBlogs] = useState(false);
  const [fetchingBlogIndex, setFetchingBlogIndex] = useState<number | null>(null);
  const [isLoadingBlogLinks, setIsLoadingBlogLinks] = useState(false);
  const [isGeneratingSlug, setIsGeneratingSlug] = useState(false);
  const [isFindingCoordinates, setIsFindingCoordinates] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportPickerOpen, setIsImportPickerOpen] = useState(false);
  const [isPreviewTestOpen, setIsPreviewTestOpen] = useState(false);
  const [previewTestMode, setPreviewTestMode] = useState<RulePreviewMode>("compact");
  const [importQuery, setImportQuery] = useState("");
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [isRegionFilterOpen, setIsRegionFilterOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedCourt = useMemo(
    () => courts.find((court) => court.id === selectedId) ?? null,
    [courts, selectedId]
  );

  function isBookingFieldVisible(key: keyof Court) {
    if (legacyBookingRuleFieldKeys.has(key)) return false;

    if (commonBookingFieldKeys.has(key)) return true;

    return false;
  }

  const regionOptions = useMemo(() => {
    return Array.from(
      new Set(courts.map((court) => stringifyValue(court.basic_region).trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "ko"));
  }, [courts]);

  const cityOptionsByRegion = useMemo(() => {
    return regionOptions.reduce<Record<string, string[]>>((map, region) => {
      map[region] = Array.from(
        new Set(
          courts
            .filter((court) => stringifyValue(court.basic_region).trim() === region)
            .map((court) => stringifyValue(court.basic_city).trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, "ko"));
      return map;
    }, {});
  }, [courts, regionOptions]);

  const visibleCityRegions = selectedRegions.length > 0 ? selectedRegions : regionOptions;
  const activeRegionFilterCount = selectedRegions.length + selectedCities.length;

  const filteredCourts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const searchedCourts = courts.filter((court) => {
      const courtRegion = stringifyValue(court.basic_region).trim();
      const courtCity = stringifyValue(court.basic_city).trim();
      const matchesRegion = selectedRegions.length === 0 || selectedRegions.includes(courtRegion);
      const matchesCity = selectedCities.length === 0 || selectedCities.includes(courtCity);

      if (!matchesRegion || !matchesCity) return false;
      if (sportFilter !== "all" && (court.sport_type ?? "tennis") !== sportFilter) return false;
      if (!keyword) return true;

      return (
          [
            court.basic_court_name,
            court.basic_region,
            court.basic_city,
            court.basic_address,
            court.slug,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(keyword))
      );
    });

    return [...searchedCourts].sort((a, b) => {
      const direction = sortDirection === "asc" ? 1 : -1;
      const nameComparison = stringifyValue(a.basic_court_name).localeCompare(
        stringifyValue(b.basic_court_name),
        "ko"
      );

      if (sortKey === "updated_at") {
        const compared = dateTimeValue(a.updated_at) - dateTimeValue(b.updated_at);
        return compared === 0 ? nameComparison : compared * direction;
      }

      if (sortKey === "use_or_not") {
        const compared = Number(Boolean(a.use_or_not)) - Number(Boolean(b.use_or_not));
        return compared === 0 ? nameComparison : compared * direction;
      }

      return nameComparison * direction;
    });
  }, [courts, query, selectedCities, selectedRegions, sortDirection, sortKey, sportFilter]);

  const filteredCourtIds = useMemo(
    () => filteredCourts.map((court) => court.id).filter(Boolean),
    [filteredCourts]
  );
  const checkedCourtIdSet = useMemo(() => new Set(checkedCourtIds), [checkedCourtIds]);
  const isAllFilteredChecked =
    filteredCourtIds.length > 0 && filteredCourtIds.every((id) => checkedCourtIdSet.has(id));

  function toggleSelectedRegion(region: string) {
    setSelectedRegions((current) => {
      const next = current.includes(region)
        ? current.filter((value) => value !== region)
        : [...current, region];
      const allowedRegions = next.length > 0 ? next : regionOptions;
      const allowedCities = new Set(
        allowedRegions.flatMap((regionName) => cityOptionsByRegion[regionName] ?? [])
      );
      setSelectedCities((currentCities) =>
        currentCities.filter((city) => allowedCities.has(city))
      );
      return next;
    });
  }

  function toggleSelectedCity(city: string) {
    setSelectedCities((current) =>
      current.includes(city)
        ? current.filter((value) => value !== city)
        : [...current, city]
    );
  }

  function resetListFilters() {
    setSelectedRegions([]);
    setSelectedCities([]);
    setQuery("");
    setSportFilter("all");
  }

  function toggleCheckedCourt(courtId: string) {
    setCheckedCourtIds((current) =>
      current.includes(courtId)
        ? current.filter((id) => id !== courtId)
        : [...current, courtId]
    );
  }

  function toggleCheckAllFilteredCourts() {
    setCheckedCourtIds((current) => {
      const currentSet = new Set(current);
      if (isAllFilteredChecked) {
        return current.filter((id) => !filteredCourtIds.includes(id));
      }

      filteredCourtIds.forEach((id) => currentSet.add(id));
      return Array.from(currentSet);
    });
  }

  async function updateCheckedCourtsVisibility(useOrNot: boolean) {
    if (checkedCourtIds.length === 0) return;

    setIsBulkUpdating(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: checkedCourtIds, use_or_not: useOrNot }),
      });
      const data = await readAdminResponse(response, "노출 여부를 변경하지 못했습니다.");
      const updatedCourts = (data.courts ?? []) as Court[];

      setCourts((current) =>
        current.map((court) => updatedCourts.find((updated) => updated.id === court.id) ?? court)
      );
      setCheckedCourtIds([]);
      setMessage(`${data.updatedCount ?? updatedCourts.length}개 테니스장의 노출 여부를 ${useOrNot ? "YES" : "NO"}로 변경했습니다.`);
    } catch (bulkUpdateError) {
      setError(
        bulkUpdateError instanceof Error
          ? bulkUpdateError.message
          : "노출 여부를 변경하지 못했습니다."
      );
    } finally {
      setIsBulkUpdating(false);
    }
  }

  const importPickerCourts = useMemo(() => {
    const keyword = importQuery.trim().toLowerCase();

    return courts.filter((court) => {
      if (court.id === form.id) return false;
      if (!keyword) return true;

      return [
        court.basic_court_name,
        court.basic_region,
        court.basic_city,
        court.basic_address,
        court.slug,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
    });
  }, [courts, form.id, importQuery]);

  function handleSort(nextSortKey: CourtSortKey) {
    if (nextSortKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextSortKey);
    setSortDirection("asc");
  }

  function renderSortLabel(label: string, key: CourtSortKey) {
    if (sortKey !== key) return label;
    return `${label} ${sortDirection === "asc" ? "↑" : "↓"}`;
  }

  async function loadCourts() {
    setIsLoading(true);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts", { cache: "no-store" });
      const data = await readAdminResponse(response, "목록을 불러오지 못했습니다.");

      setCourts(data.courts ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }

  async function syncSeoulLinks() {
    setIsSyncingSeoulLinks(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/seoul-link-sync", {
        method: "POST",
      });
      const data = await readAdminResponse(response, "서울시 예약 링크를 동기화하지 못했습니다.");

      await loadCourts();
      setMessage(
        `서울시 예약 링크 동기화 완료: ${data.checkedCourts ?? 0}개 확인, ${data.updatedCourts ?? 0}개 업데이트`
      );
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : "서울시 예약 링크를 동기화하지 못했습니다.");
    } finally {
      setIsSyncingSeoulLinks(false);
    }
  }

  function padBlogLinks(links: CourtBlogLinkDraft[]) {
    const nextLinks: CourtBlogLinkDraft[] = links.slice(0, 3).map((link, index) => ({
      ...link,
      sort_order: index,
    }));

    while (nextLinks.length < 3) {
      nextLinks.push(createEmptyBlogLinks()[nextLinks.length]);
    }

    return nextLinks;
  }

  function getBlogUrls(links: CourtBlogLinkDraft[]) {
    return links.map((link) => stringifyValue(link.url).trim()).filter(Boolean);
  }

  function rememberBlogUrls(links: CourtBlogLinkDraft[]) {
    const urls = getBlogUrls(links);
    setBlogSeenUrls((current) => Array.from(new Set([...current, ...urls])));
  }

  async function loadBlogLinks(courtId: string) {
    setIsLoadingBlogLinks(true);

    try {
      const response = await adminFetch(
        `/api/admin/courts/blog-links?courtId=${encodeURIComponent(courtId)}`,
        { cache: "no-store" }
      );
      const data = await readAdminResponse(response, "블로그 링크를 불러오지 못했습니다.");

      const loadedLinks = padBlogLinks(data.links ?? []);
      setBlogLinks(loadedLinks);
      setBlogSeenUrls(getBlogUrls(loadedLinks));
    } catch (blogError) {
      setBlogLinks(createEmptyBlogLinks());
      setBlogSeenUrls([]);
      setError(blogError instanceof Error ? blogError.message : "블로그 링크를 불러오지 못했습니다.");
    } finally {
      setIsLoadingBlogLinks(false);
    }
  }

  async function loadCourtFees(courtId: string) {
    try {
      const response = await adminFetch(
        `/api/admin/courts/booking-rule-fees?courtId=${encodeURIComponent(courtId)}`,
        { cache: "no-store" }
      );
      const data = await readAdminResponse(response, "요금정보를 불러오지 못했습니다.");
      setFeeDrafts(((data.fees ?? []) as CourtBookingRuleFee[]).map(toCourtFeeDraft));
    } catch (feeError) {
      setFeeDrafts([]);
      setError(feeError instanceof Error ? feeError.message : "요금정보를 불러오지 못했습니다.");
    }
  }

  async function refreshBookingRules(courtId: string) {
    const response = await adminFetch(
      `/api/admin/courts/booking-rules?courtId=${encodeURIComponent(courtId)}`,
      { cache: "no-store" }
    );
    const data = await readAdminResponse(response, "예약 규칙을 불러오지 못했습니다.");
    const rules = sortBookingRules(data.rules ?? []);

    setForm((current) => ({ ...current, court_booking_rules: rules }));
    setCourts((current) =>
      current.map((court) =>
        court.id === courtId ? { ...court, court_booking_rules: rules } : court
      )
    );
    return rules;
  }

  function markCourtUpdatedAt(courtId: string, updatedAt = new Date().toISOString()) {
    setForm((current) =>
      stringifyValue(current.id) === courtId ? { ...current, updated_at: updatedAt } : current
    );
    setCourts((current) =>
      current.map((court) => (court.id === courtId ? { ...court, updated_at: updatedAt } : court))
    );
  }

  useEffect(() => {
    loadCourts();
  }, []);

  function selectCourt(court: Court) {
    setSelectedId(court.id);
    setForm(toForm(court));
    setBlogLinks(createEmptyBlogLinks());
    setBlogSeenUrls([]);
    setFeeDrafts([]);
    setRuleDraft(null);
    setEditingRuleId(null);
    loadBlogLinks(court.id);
    loadCourtFees(court.id);
    setIsFormOpen(true);
    setMessage(null);
    setError(null);
  }

  function startCreate() {
    setSelectedId(null);
    setForm(emptyForm);
    setBlogLinks(createEmptyBlogLinks());
    setBlogSeenUrls([]);
    setFeeDrafts([]);
    setRuleDraft(null);
    setEditingRuleId(null);
    setIsFormOpen(true);
    setMessage(null);
    setError(null);
  }

  function closeForm() {
    setIsFormOpen(false);
    setIsImportPickerOpen(false);
    setIsPreviewTestOpen(false);
    setIsSeoulRuleCandidateOpen(false);
    setSeoulRuleCandidates([]);
    setRuleDraft(null);
    setEditingRuleId(null);
    setFeeDrafts([]);
    setMessage(null);
    setError(null);
  }

  function addFeeDraft() {
    const usedRuleIds = new Set(feeDrafts.map((fee) => fee.bookingRuleId));
    const availableRule = sortBookingRules(form.court_booking_rules).find(
      (rule) => !usedRuleIds.has(rule.id)
    );
    if (!availableRule) return;

    setFeeDrafts((current) => [...current, createCourtFeeDraft(availableRule.id)]);
  }

  function updateFeeDraft(
    feeId: string,
    key: CourtFeeTextField,
    value: string
  ) {
    setFeeDrafts((current) =>
      current.map((fee) => (fee.id === feeId ? { ...fee, [key]: value } : fee))
    );
  }

  function updateFeeLightingFeeSeparate(feeId: string, checked: boolean) {
    setFeeDrafts((current) =>
      current.map((fee) =>
        fee.id === feeId
          ? {
              ...fee,
              lightingFeeSeparate: checked,
              ...(!checked
                ? { lightingFeeAmount: "", lightingStartTime: "" }
                : fee.lightingFeeBasisHours
                  ? {}
                  : { lightingFeeBasisHours: fee.priceBasisHours || "1" }),
            }
          : fee
      )
    );
  }

  function updateFeeFree(feeId: string, checked: boolean) {
    setFeeDrafts((current) =>
      current.map((fee) =>
        fee.id === feeId
          ? {
              ...fee,
              isFree: checked,
              ...(checked
                ? {
                    lightingFeeSeparate: false,
                    lightingFeeAmount: "",
                    lightingStartTime: "",
                  }
                : {}),
            }
          : fee
      )
    );
  }

  function deleteFeeDraft(feeId: string) {
    setFeeDrafts((current) => current.filter((fee) => fee.id !== feeId));
  }

  async function importCourtDetails(source: Court) {
    setForm((current) => {
      const currentCourtId = stringifyValue(current.id);
      const keep = {
        id: current.id,
        basic_court_name: current.basic_court_name,
        slug: current.slug,
        use_or_not: current.use_or_not,
        booking_site_link: current.booking_site_link,
      };
      const importedForm = toForm(source);

      return {
        ...importedForm,
        ...keep,
        court_booking_rules: cloneBookingRulesForImport(source.court_booking_rules, currentCourtId),
      };
    });
    setIsImportPickerOpen(false);
    setImportQuery("");
    setIsLoadingBlogLinks(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch(
        `/api/admin/courts/blog-links?courtId=${encodeURIComponent(source.id)}`,
        { cache: "no-store" }
      );
      const data = await readAdminResponse(response, "블로그 링크를 불러오지 못했습니다.");

      const importedBlogLinks = padBlogLinks(data.links ?? []);
      setBlogLinks(importedBlogLinks);
      setBlogSeenUrls(getBlogUrls(importedBlogLinks));
      setMessage(
        `${source.basic_court_name ?? "선택한 테니스장"}의 정보와 블로그글을 불러왔습니다.`
      );
    } catch (blogError) {
      setBlogLinks(createEmptyBlogLinks());
      setBlogSeenUrls([]);
      setError(
        blogError instanceof Error
          ? blogError.message
          : "블로그 링크를 불러오지 못했습니다."
      );
    } finally {
      setIsLoadingBlogLinks(false);
    }
  }

  async function findSeoulRuleCandidates() {
    const courtName =
      stringifyValue(form.source_service_name).trim() ||
      stringifyValue(form.basic_court_name).trim();

    if (!courtName) {
      setError("서울시 예약 링크를 찾으려면 테니스장명이 필요합니다.");
      return;
    }

    setIsFindingSeoulRuleCandidates(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/seoul-rule-candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtName,
          city: form.source_area_name || form.basic_city || form.basic_region,
          address: form.source_place_name || form.basic_address,
          sourceMatchKey: form.source_match_key,
          weekdayFrom: form.source_time_min || form.basic_time_of_use_weekday_from,
          weekdayTo: form.source_time_max || form.basic_time_of_use_weekday_to,
        }),
      });
      const data = await readAdminResponse(response, "서울시 예약 링크 후보를 찾지 못했습니다.");
      const candidates = (data.candidates ?? []) as SeoulRuleCandidate[];

      setSeoulRuleCandidates(candidates);
      setIsSeoulRuleCandidateOpen(true);
      if (candidates.length === 0) {
        setMessage("조건에 맞는 서울시 예약 링크 후보가 없습니다.");
      }
    } catch (candidateError) {
      setError(
        candidateError instanceof Error
          ? candidateError.message
          : "서울시 예약 링크 후보를 찾지 못했습니다."
      );
    } finally {
      setIsFindingSeoulRuleCandidates(false);
    }
  }

  function buildRuleFromSeoulCandidate(
    candidate: SeoulRuleCandidate,
    baseRule?: CourtBookingRule
  ): CourtBookingRuleDraft {
    const nextSortOrder =
      sortBookingRules(form.court_booking_rules).reduce(
        (maxSortOrder, rule) => Math.max(maxSortOrder, rule.sort_order),
        0
      ) + 10;

    return {
      ...(baseRule ?? createEmptyBookingRuleDraft(stringifyValue(form.id), nextSortOrder)),
      label:
        baseRule?.label ||
        candidate.bookingRoundLabel ||
        candidate.usagePeriodLabel ||
        candidate.serviceName ||
        "서울시 예약",
      rule_type: baseRule?.rule_type || "checking",
      reservation_url: candidate.serviceUrl || baseRule?.reservation_url || "",
      booking_round_label: candidate.bookingRoundLabel || baseRule?.booking_round_label || "",
      usage_period_label: candidate.usagePeriodLabel || baseRule?.usage_period_label || "",
      is_active: baseRule?.is_active ?? true,
      sort_order: baseRule?.sort_order ?? nextSortOrder,
    };
  }

  async function applySeoulRuleCandidate(
    candidate: SeoulRuleCandidate,
    targetRule?: CourtBookingRule
  ) {
    const courtId = stringifyValue(form.id);
    const nextRule = buildRuleFromSeoulCandidate(candidate, targetRule);
    const shouldUpdateOpenDraft = Boolean(targetRule && editingRuleId === targetRule.id);

    setIsApplyingSeoulRuleCandidate(true);
    setMessage(null);
    setError(null);

    try {
      if (!courtId || targetRule?.id.startsWith(TEMP_BOOKING_RULE_ID_PREFIX)) {
        const tempRule = {
          ...normalizeBookingRuleForSave(nextRule),
          id: targetRule?.id || createTempBookingRuleId(),
          court_id: courtId,
          is_active: nextRule.is_active !== false,
          sort_order: numberOrNull(nextRule.sort_order) ?? 0,
        } as CourtBookingRule;

        setForm((current) => {
          const currentRules = sortBookingRules(current.court_booking_rules);
          const nextRules = targetRule
            ? currentRules.map((rule) => (rule.id === targetRule.id ? tempRule : rule))
            : [...currentRules, tempRule];

          return { ...current, court_booking_rules: sortBookingRules(nextRules) };
        });
        if (shouldUpdateOpenDraft) {
          setRuleDraft({
            ...tempRule,
            open_time: toTimeInputValue(tempRule.open_time),
          });
        }
        setMessage("서울시 예약 링크를 임시 예약 규칙에 반영했습니다.");
        return;
      }

      const payload = {
        ...normalizeBookingRuleForSave(nextRule),
        court_id: courtId,
      };
      const response = await adminFetch("/api/admin/courts/booking-rules", {
        method: targetRule ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetRule ? { ...payload, id: targetRule.id } : payload),
      });

      await readAdminResponse(response, "서울시 예약 링크를 예약 규칙에 반영하지 못했습니다.");
      await refreshBookingRules(courtId);
      markCourtUpdatedAt(courtId);
      if (shouldUpdateOpenDraft && targetRule) {
        setRuleDraft({
          ...targetRule,
          ...nextRule,
          id: targetRule.id,
          court_id: courtId,
          open_time: toTimeInputValue(nextRule.open_time),
        });
      }
      setMessage(
        targetRule
          ? "서울시 예약 링크를 기존 예약 규칙에 연결했습니다."
          : "서울시 예약 링크를 새 예약 규칙으로 추가했습니다."
      );
    } catch (candidateError) {
      setError(
        candidateError instanceof Error
          ? candidateError.message
          : "서울시 예약 링크를 예약 규칙에 반영하지 못했습니다."
      );
    } finally {
      setIsApplyingSeoulRuleCandidate(false);
    }
  }

  function startCreateBookingRule() {
    const nextSortOrder =
      sortBookingRules(form.court_booking_rules).reduce(
        (maxSortOrder, rule) => Math.max(maxSortOrder, rule.sort_order),
        0
      ) + 10;

    setEditingRuleId(null);
    setRuleDraft(createEmptyBookingRuleDraft(stringifyValue(form.id), nextSortOrder));
    setMessage(null);
    setError(null);
  }

  function startEditBookingRule(rule: CourtBookingRule) {
    setEditingRuleId(rule.id);
    setRuleDraft({
      ...rule,
      target_condition: getBookingRuleCondition(rule),
      open_time: toTimeInputValue(rule.open_time),
    });
    setMessage(null);
    setError(null);
  }

function updateBookingRuleDraft(key: keyof CourtBookingRuleDraft, value: unknown) {
    setRuleDraft((current) => {
      if (!current) return current;

      if (key === "rule_type") {
        const ruleType = stringifyValue(value);
        const keepsSchedule =
          ruleType === "fixed_schedule" || ruleType === "ordinal" || ruleType === "interval_weekly";
        const keepsTime = keepsSchedule || ruleType === "rolling" || ruleType === "monthly_relative";

        return {
          ...current,
          rule_type: ruleType,
          open_type: ruleType === "interval_weekly" ? "week" : keepsSchedule ? current.open_type || "day" : null,
          open_day_of_month: ruleType === "fixed_schedule" ? current.open_day_of_month : null,
          open_day_of_week: keepsSchedule ? current.open_day_of_week : null,
          open_ordinal: ruleType === "ordinal" ? current.open_ordinal : null,
          open_time: keepsTime ? current.open_time : null,
          open_offset:
            ruleType === "fixed_schedule" ||
            ruleType === "rolling" ||
            ruleType === "ordinal" ||
            ruleType === "interval_weekly" ||
            ruleType === "monthly_relative"
              ? current.open_offset
              : null,
          open_date_adjustment:
            ruleType === "fixed_schedule" || ruleType === "ordinal" ? current.open_date_adjustment || "none" : "none",
          interval_weeks: ruleType === "interval_weekly" ? current.interval_weeks || 2 : null,
          anchor_date:
            ruleType === "interval_weekly" || ruleType === "monthly_relative"
              ? current.anchor_date || null
              : null,
          lottery_desc: ruleType === "lottery" ? current.lottery_desc : null,
        };
      }

      if (key === "open_type") {
        const openType = stringifyValue(value);

        return {
          ...current,
          open_type: openType,
          open_day_of_month:
            current.rule_type === "fixed_schedule" && (openType === "day" || openType === "week")
              ? current.open_day_of_month
              : null,
          open_day_of_week: openType === "week" ? current.open_day_of_week : null,
          open_date_adjustment: openType === "day" || openType === "week" ? current.open_date_adjustment || "none" : "none",
        };
      }

      if (key === "open_ordinal" && numberOrNull(value) === -2) {
        return { ...current, open_ordinal: value as number, open_day_of_week: null };
      }

      return { ...current, [key]: value };
    });
  }

  function cancelBookingRuleEdit() {
    setEditingRuleId(null);
    setRuleDraft(null);
  }

  async function saveBookingRule() {
    const courtId = stringifyValue(form.id);
    if (!ruleDraft) return;

    setIsSavingRule(true);
    setMessage(null);
    setError(null);

    try {
      const payload = {
        ...normalizeBookingRuleForSave(ruleDraft),
        court_id: courtId || stringifyValue(ruleDraft.court_id),
      };

      if (!courtId) {
        const tempRule = {
          ...payload,
          id:
            editingRuleId ||
            createTempBookingRuleId(),
          court_id: "",
          is_active: payload.is_active !== false,
          sort_order: numberOrNull(payload.sort_order) ?? 0,
        } as CourtBookingRule;

        setForm((current) => {
          const currentRules = sortBookingRules(current.court_booking_rules);
          const nextRules = editingRuleId
            ? currentRules.map((rule) => (rule.id === editingRuleId ? tempRule : rule))
            : [...currentRules, tempRule];

          return { ...current, court_booking_rules: sortBookingRules(nextRules) };
        });
        setEditingRuleId(null);
        setRuleDraft(null);
        setMessage("예약 규칙을 임시로 저장했습니다. 테니스장을 저장하면 함께 저장됩니다.");
        return;
      }

      const response = await adminFetch("/api/admin/courts/booking-rules", {
        method: editingRuleId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingRuleId ? { ...payload, id: editingRuleId } : payload),
      });
      await readAdminResponse(response, "예약 규칙을 저장하지 못했습니다.");
      await refreshBookingRules(courtId);
      markCourtUpdatedAt(courtId);
      setEditingRuleId(null);
      setRuleDraft(null);
      setMessage("예약 규칙을 저장했습니다.");
    } catch (ruleError) {
      setError(ruleError instanceof Error ? ruleError.message : "예약 규칙을 저장하지 못했습니다.");
    } finally {
      setIsSavingRule(false);
    }
  }

  async function deleteBookingRule(rule: CourtBookingRule) {
    const courtId = stringifyValue(form.id);

    const ok = window.confirm(
      `${formatRuleDisplayText(rule.label) || formatRuleEligibility(rule.eligibility)} 규칙을 삭제할까요?`
    );
    if (!ok) return;

    if (!courtId || rule.id.startsWith(TEMP_BOOKING_RULE_ID_PREFIX)) {
      setForm((current) => ({
        ...current,
        court_booking_rules: sortBookingRules(current.court_booking_rules).filter(
          (currentRule) => currentRule.id !== rule.id
        ),
      }));
      if (editingRuleId === rule.id) {
        setEditingRuleId(null);
        setRuleDraft(null);
      }
      setFeeDrafts((current) =>
        current.filter((fee) => fee.bookingRuleId !== rule.id)
      );
      setMessage("임시 예약 규칙을 삭제했습니다.");
      return;
    }

    setIsSavingRule(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch(
        `/api/admin/courts/booking-rules?id=${encodeURIComponent(rule.id)}`,
        { method: "DELETE" }
      );
      await readAdminResponse(response, "예약 규칙을 삭제하지 못했습니다.");
      await refreshBookingRules(courtId);
      markCourtUpdatedAt(courtId);
      setFeeDrafts((current) =>
        current.filter((fee) => fee.bookingRuleId !== rule.id)
      );
      if (editingRuleId === rule.id) {
        setEditingRuleId(null);
        setRuleDraft(null);
      }
      setMessage("예약 규칙을 삭제했습니다.");
    } catch (ruleError) {
      setError(ruleError instanceof Error ? ruleError.message : "예약 규칙을 삭제하지 못했습니다.");
    } finally {
      setIsSavingRule(false);
    }
  }

  function updateField(key: keyof Court, value: unknown) {
    setForm((current): CourtForm => {
      if (key === "time_of_use_same") {
        const isSame = Boolean(value);

        return {
          ...current,
          time_of_use_same: isSame,
          basic_time_of_use_weekend_from: isSame
            ? current.basic_time_of_use_weekday_from
            : current.basic_time_of_use_weekend_from,
          basic_time_of_use_weekend_to: isSame
            ? current.basic_time_of_use_weekday_to
            : current.basic_time_of_use_weekend_to,
        };
      }

      if (
        key === "basic_time_of_use_weekday_from" &&
        current.time_of_use_same
      ) {
        return {
          ...current,
          basic_time_of_use_weekday_from: stringifyValue(value) || null,
          basic_time_of_use_weekend_from: stringifyValue(value) || null,
        };
      }

      if (
        key === "basic_time_of_use_weekday_to" &&
        current.time_of_use_same
      ) {
        return {
          ...current,
          basic_time_of_use_weekday_to: stringifyValue(value) || null,
          basic_time_of_use_weekend_to: stringifyValue(value) || null,
        };
      }

      if (
        key === "booking_eligibility_first" &&
        !hasPriorityEligibility(stringifyValue(value))
      ) {
        return {
          ...current,
          booking_eligibility_first: stringifyValue(value) || null,
          booking_open_day_owner: null,
          booking_open_time_owner: null,
        };
      }

      if (key === "booking_eligibility_second" && value !== "normal") {
        return {
          ...current,
          booking_eligibility_second: stringifyValue(value) || null,
          booking_open_day_normal: null,
          booking_open_time_normal: null,
        };
      }

      if (key === "booking_rule_type") {
        const ruleType = stringifyValue(value) || null;
        const keepsSchedule = ruleType === "fixed_schedule" || ruleType === "ordinal";
        const keepsRolling = ruleType === "rolling";
        const keepsLottery = ruleType === "lottery";

        return {
          ...current,
          booking_rule_type: ruleType,
          booking_lottery_desc: ruleType === "lottery" ? current.booking_lottery_desc : null,
          booking_open_type: keepsSchedule ? current.booking_open_type : null,
          booking_eligibility_first:
            keepsSchedule || keepsRolling || keepsLottery ? current.booking_eligibility_first : null,
          booking_eligibility_second:
            keepsSchedule || keepsRolling || keepsLottery ? current.booking_eligibility_second : null,
          booking_open_ordinal: ruleType === "ordinal" ? current.booking_open_ordinal : null,
          booking_open_day_of_month:
            ruleType === "fixed_schedule" ? current.booking_open_day_of_month : null,
          booking_open_day_of_week: keepsSchedule ? current.booking_open_day_of_week : null,
          booking_open_day_owner:
            ruleType === "fixed_schedule" ? current.booking_open_day_owner : null,
          booking_open_time_owner:
            keepsSchedule || keepsRolling || keepsLottery ? current.booking_open_time_owner : null,
          booking_open_day_normal:
            ruleType === "fixed_schedule" ? current.booking_open_day_normal : null,
          booking_open_time_normal:
            keepsSchedule || keepsRolling || keepsLottery ? current.booking_open_time_normal : null,
          booking_open_offset:
            ruleType === "fixed_schedule" || keepsRolling ? current.booking_open_offset : null,
          booking_normal_iscurrentmonth:
            ruleType === "fixed_schedule" ? current.booking_normal_iscurrentmonth : null,
        };
      }

      if (key === "booking_open_type") {
        const openType = stringifyValue(value) || null;

        return {
          ...current,
          booking_open_type: openType,
          booking_open_day_owner:
            openType === "day" ? current.booking_open_day_owner : null,
          booking_open_day_normal:
            openType === "day" ? current.booking_open_day_normal : null,
          booking_open_ordinal:
            current.booking_rule_type === "ordinal" ? current.booking_open_ordinal : null,
          booking_open_day_of_month:
            openType === "week" && current.booking_rule_type === "fixed_schedule"
              ? current.booking_open_day_of_month
              : null,
          booking_open_day_of_week:
            openType === "week" ? current.booking_open_day_of_week : null,
        };
      }

      return { ...current, [key]: value } as CourtForm;
    });
  }

  function updateBadmintonSurfaceCount(
    surfaceType: CourtSurfaceType,
    key: "indoor_count" | "outdoor_count",
    value: string
  ) {
    const count = value === "" ? 0 : Math.max(0, Math.trunc(Number(value) || 0));
    setForm((current) => {
      const rows = [...(current.court_surface_counts ?? [])];
      const index = rows.findIndex((row) => row.surface_type === surfaceType);
      const nextRow = {
        ...(index >= 0 ? rows[index] : { surface_type: surfaceType, indoor_count: 0, outdoor_count: 0 }),
        [key]: count,
      };
      if (index >= 0) rows[index] = nextRow;
      else rows.push(nextRow);
      return { ...current, court_surface_counts: rows };
    });
  }

  function openMapLink() {
    const mapLink = stringifyValue(form.basic_map_link).trim();
    if (!mapLink) return;

    window.open(mapLink, "_blank", "noopener,noreferrer");
  }

  function openReservationLink() {
    const reservationLink = stringifyValue(form.booking_site_link).trim();
    if (!reservationLink) return;

    window.open(reservationLink, "_blank", "noopener,noreferrer");
  }

  function openDetailPreview() {
    const courtId = stringifyValue(form.id).trim();
    if (!courtId) return;

    const mapLink = stringifyValue(form.basic_map_link).trim();
    const relatedCourts = mapLink
      ? courts
          .filter(
            (court) =>
              court.id !== courtId && stringifyValue(court.basic_map_link).trim() === mapLink
          )
          .map((court) => ({
            id: court.id,
            slug: court.slug ?? null,
            basic_court_name: court.basic_court_name ?? null,
            basic_owner_type: court.basic_owner_type ?? null,
            basic_region: court.basic_region ?? null,
            basic_city: court.basic_city ?? null,
          }))
      : [];

    try {
      window.localStorage.setItem(
        `${ADMIN_DETAIL_PREVIEW_STORAGE_PREFIX}${courtId}`,
        JSON.stringify({
          savedAt: Date.now(),
          court: {
            ...toPreviewCourt(form),
            court_booking_rule_fees: feeDrafts.map(toCourtFeePayload),
          },
          blogLinks: blogLinks.filter((link) => stringifyValue(link.url).trim()),
          relatedCourts,
        })
      );
    } catch {
      // 임시 저장이 불가능해도 테스트 페이지가 DB 데이터를 불러올 수 있습니다.
    }

    window.location.assign(
      `/admin/courtslist/${encodeURIComponent(courtId)}/detail-preview`
    );
  }

  async function findCoordinates() {
    const address = stringifyValue(form.basic_address).trim();
    const name = stringifyValue(form.basic_court_name).trim();
    const mapLink = stringifyValue(form.basic_map_link).trim();

    if (!address && !name && !mapLink) {
      setError("주소, 테니스장명, 지도 링크 중 하나가 있어야 좌표를 찾을 수 있습니다.");
      return;
    }

    setIsFindingCoordinates(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, name, mapLink }),
      });
      const data = await readAdminResponse(response, "좌표를 찾지 못했습니다.");

      updateField("basic_latitude", String(data.lat));
      updateField("basic_longitude", String(data.lng));
      setMessage(`좌표를 찾았습니다. (${data.source ?? "geocode"})`);
    } catch (coordinateError) {
      setError(coordinateError instanceof Error ? coordinateError.message : "좌표를 찾지 못했습니다.");
    } finally {
      setIsFindingCoordinates(false);
    }
  }

  async function generateSlug() {
    const name = stringifyValue(form.basic_court_name).trim();
    const hasSavedSlug = Boolean(form.id && stringifyValue(form.slug).trim());
    if (!name || hasSavedSlug) return;

    setIsGeneratingSlug(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await readAdminResponse(response, "slug를 생성하지 못했습니다.");

      updateField("slug", data.slug);
      setMessage("상세페이지 slug를 생성했습니다.");
    } catch (slugError) {
      setError(slugError instanceof Error ? slugError.message : "slug를 생성하지 못했습니다.");
    } finally {
      setIsGeneratingSlug(false);
    }
  }

  async function fetchSeoulCandidate() {
    setIsFetchingSeoulCandidate(true);
    setSelectedId(null);
    setBlogLinks(createEmptyBlogLinks());
    setRuleDraft(null);
    setEditingRuleId(null);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/seoul-candidate", {
        cache: "no-store",
      });
      const data = await readAdminResponse(response, "서울시 API 후보를 가져오지 못했습니다.");

      setForm({
        ...emptyForm,
        ...data.court,
        court_booking_rules: [createSeoulCandidateBookingRuleDraft()],
      });
      const range = data.meta?.apiRange ? ` API 구간 ${data.meta.apiRange}` : "";
      setMessage(`서울시 API에서 신규 후보 1건을 불러왔습니다.${range} 예약 규칙 확인 필요 항목을 함께 만들었습니다.`);
    } catch (candidateError) {
      setError(
        candidateError instanceof Error
          ? candidateError.message
          : "서울시 API 후보를 가져오지 못했습니다."
      );
    } finally {
      setIsFetchingSeoulCandidate(false);
    }
  }

  function updateBlogLink(index: number, key: keyof CourtBlogLinkDraft, value: string) {
    setBlogLinks((current) =>
      padBlogLinks(current).map((link, linkIndex) =>
        linkIndex === index ? { ...link, [key]: value, sort_order: index } : link
      )
    );
  }

  function clearBlogLink(index: number) {
    setBlogLinks((current) =>
      padBlogLinks(current).map((link, linkIndex) =>
        linkIndex === index ? { ...createEmptyBlogLinks()[index], sort_order: index } : link
      )
    );
  }

  async function fetchBlogLinksFromNaver() {
    const courtName = stringifyValue(form.basic_court_name).trim();
    const region = stringifyValue(form.basic_region).trim();
    const city = stringifyValue(form.basic_city).trim();

    if (!courtName) {
      setError("테니스장명을 입력해야 블로그를 불러올 수 있습니다.");
      return;
    }

    setIsFetchingBlogs(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch("/api/admin/courts/blog-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courtName, region, city, count: 3 }),
      });
      const data = await readAdminResponse(response, "블로그를 불러오지 못했습니다.");
      const nextLinks = padBlogLinks(data.links ?? []);

      setBlogLinks(nextLinks);
      setBlogSeenUrls(getBlogUrls(nextLinks));
      setMessage(`네이버 블로그 검색 결과를 불러왔습니다. (${data.query ?? courtName})`);
    } catch (blogError) {
      setError(blogError instanceof Error ? blogError.message : "블로그를 불러오지 못했습니다.");
    } finally {
      setIsFetchingBlogs(false);
    }
  }

  async function fetchAlternativeBlogLink(index: number) {
    const courtName = stringifyValue(form.basic_court_name).trim();
    const region = stringifyValue(form.basic_region).trim();
    const city = stringifyValue(form.basic_city).trim();

    if (!courtName) {
      setError("테니스장명을 입력해야 다른 글을 불러올 수 있습니다.");
      return;
    }

    setFetchingBlogIndex(index);
    setMessage(null);
    setError(null);

    try {
      const excludeUrls = Array.from(new Set([...blogSeenUrls, ...getBlogUrls(blogLinks)]));
      const response = await adminFetch("/api/admin/courts/blog-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courtName, region, city, excludeUrls, count: 1 }),
      });
      const data = await readAdminResponse(response, "다른 블로그 글을 불러오지 못했습니다.");
      const nextLink = data.links?.[0];

      if (!nextLink) {
        setError("더 이상 불러올 블로그 글을 찾지 못했습니다.");
        return;
      }

      setBlogLinks((current) =>
        padBlogLinks(current).map((link, linkIndex) =>
          linkIndex === index ? { ...nextLink, sort_order: index } : link
        )
      );
      rememberBlogUrls([nextLink]);
      setMessage(`블로그 ${index + 1}에 다른 글을 불러왔습니다.`);
    } catch (blogError) {
      setError(
        blogError instanceof Error ? blogError.message : "다른 블로그 글을 불러오지 못했습니다."
      );
    } finally {
      setFetchingBlogIndex(null);
    }
  }

  async function saveBlogLinksForCourt(courtId: string) {
    const response = await adminFetch("/api/admin/courts/blog-links", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courtId, links: blogLinks }),
    });
    const data = await readAdminResponse(response, "블로그 링크를 저장하지 못했습니다.");
    const savedLinks = padBlogLinks(data.links ?? []);

    setBlogLinks(savedLinks);
    rememberBlogUrls(savedLinks);
  }

  async function saveCourtFeesForCourt(courtId: string, fees: CourtFeeDraft[]) {
    const response = await adminFetch("/api/admin/courts/booking-rule-fees", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courtId,
        fees: fees.map((fee) => ({
          booking_rule_id: fee.bookingRuleId,
          is_free: fee.isFree,
          price_basis_hours: Number(fee.priceBasisHours),
          price_variants: JSON.parse(fee.priceVariantsJson || "[]"),
          outdoor_weekday_price:
            fee.outdoorWeekdayPrice === "" ? null : Number(fee.outdoorWeekdayPrice),
          outdoor_weekend_price:
            fee.outdoorWeekendPrice === "" ? null : Number(fee.outdoorWeekendPrice),
          indoor_weekday_price:
            fee.indoorWeekdayPrice === "" ? null : Number(fee.indoorWeekdayPrice),
          indoor_weekend_price:
            fee.indoorWeekendPrice === "" ? null : Number(fee.indoorWeekendPrice),
          lighting_fee_separate: fee.lightingFeeSeparate,
          lighting_fee_amount:
            fee.lightingFeeSeparate && fee.lightingFeeAmount !== ""
              ? Number(fee.lightingFeeAmount)
              : null,
          lighting_fee_basis_hours:
            fee.lightingFeeSeparate && fee.lightingFeeAmount !== ""
              ? Number(fee.lightingFeeBasisHours)
              : null,
          lighting_start_time:
            fee.lightingFeeSeparate && fee.lightingStartTime
              ? fee.lightingStartTime
              : null,
        })),
      }),
    });
    const data = await readAdminResponse(response, "요금정보를 저장하지 못했습니다.");
    const savedFees = ((data.fees ?? []) as CourtBookingRuleFee[]).map(toCourtFeeDraft);
    setFeeDrafts(savedFees);
    return savedFees;
  }

  async function savePendingBookingRulesForCourt(courtId: string, rules: CourtBookingRule[] | null | undefined) {
    const pendingRules = sortBookingRules(rules).filter((rule) =>
      rule.id.startsWith(TEMP_BOOKING_RULE_ID_PREFIX)
    );
    const savedRuleIdsByTempId = new Map<string, string>();

    for (const rule of pendingRules) {
      const response = await adminFetch("/api/admin/courts/booking-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...normalizeBookingRuleForSave(rule),
          court_id: courtId,
        }),
      });
      const data = await readAdminResponse(response, "예약 규칙을 저장하지 못했습니다.");
      const savedRule = data.rule as CourtBookingRule;
      savedRuleIdsByTempId.set(rule.id, savedRule.id);
    }

    return savedRuleIdsByTempId;
  }

  async function deletePersistedBookingRulesForCourt(courtId: string) {
    const existingRules = sortBookingRules(
      courts.find((court) => court.id === courtId)?.court_booking_rules
    ).filter((rule) => !rule.id.startsWith(TEMP_BOOKING_RULE_ID_PREFIX));

    for (const rule of existingRules) {
      const response = await adminFetch(
        `/api/admin/courts/booking-rules?id=${encodeURIComponent(rule.id)}`,
        { method: "DELETE" }
      );
      await readAdminResponse(response, "기존 예약 규칙을 삭제하지 못했습니다.");
    }
  }

  async function saveCourt() {
    setMessage(null);
    setError(null);

    if (!stringifyValue(form.slug).trim()) {
      setError("상세페이지 slug를 생성해야 저장할 수 있습니다.");
      return;
    }

    if (feeDrafts.some((fee) => !fee.isFree && !courtFeeHasAnyPrice(fee))) {
      setError(
        "유료 요금정보에는 실외 또는 실내의 평일/주말·공휴일 요금을 하나 이상 입력해주세요."
      );
      return;
    }

    setIsSaving(true);

    try {
      const isUpdate = Boolean(form.id);
      const response = await adminFetch("/api/admin/courts", {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizeForSave(form)),
      });
      const data = await readAdminResponse(response, "저장하지 못했습니다.");

      const savedCourt = data.court as Court;
      await saveBlogLinksForCourt(savedCourt.id);
      const hadPendingRules =
        sortBookingRules(form.court_booking_rules).some((rule) =>
          rule.id.startsWith(TEMP_BOOKING_RULE_ID_PREFIX)
        );
      let savedRuleIdsByTempId = new Map<string, string>();
      if (hadPendingRules) {
        if (isUpdate) {
          await deletePersistedBookingRulesForCourt(savedCourt.id);
        }
        savedRuleIdsByTempId = await savePendingBookingRulesForCourt(
          savedCourt.id,
          form.court_booking_rules
        );
      }
      const savedRules = await refreshBookingRules(savedCourt.id);
      const savedRuleIdSet = new Set(savedRules.map((rule) => rule.id));
      const mappedFeeDrafts = feeDrafts
        .map((fee) => ({
          ...fee,
          bookingRuleId: savedRuleIdsByTempId.get(fee.bookingRuleId) ?? fee.bookingRuleId,
        }))
        .filter((fee) => savedRuleIdSet.has(fee.bookingRuleId));
      const savedFees = await saveCourtFeesForCourt(savedCourt.id, mappedFeeDrafts);
      const savedCourtWithRules = {
        ...savedCourt,
        updated_at: hadPendingRules ? new Date().toISOString() : savedCourt.updated_at,
        court_booking_rules: savedRules,
        court_booking_rule_fees: savedFees.map(toCourtFeePayload),
      };
      setCourts((current) => {
        if (isUpdate) {
          return current.map((court) => (court.id === savedCourt.id ? savedCourtWithRules : court));
        }
        return [...current, savedCourtWithRules].sort((a, b) =>
          stringifyValue(a.basic_court_name).localeCompare(stringifyValue(b.basic_court_name), "ko")
        );
      });
      setSelectedId(savedCourtWithRules.id);
      setForm(toForm(savedCourtWithRules));
      setMessage(isUpdate ? "수정했습니다." : "추가했습니다.");
      setIsFormOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "저장하지 못했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteCourt() {
    if (!selectedCourt) return;

    const ok = window.confirm(`${selectedCourt.basic_court_name ?? "선택한 시설"}을 삭제할까요?`);
    if (!ok) return;

    setIsSaving(true);
    setMessage(null);
    setError(null);

    try {
      const response = await adminFetch(`/api/admin/courts?id=${encodeURIComponent(selectedCourt.id)}`, {
        method: "DELETE",
      });
      await readAdminResponse(response, "삭제하지 못했습니다.");

      setCourts((current) => current.filter((court) => court.id !== selectedCourt.id));
      setSelectedId(null);
      setForm(emptyForm);
      setIsFormOpen(false);
      setMessage("삭제했습니다.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "삭제하지 못했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-4 border-b border-[#2c2c2c] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-[#a7a7a7]">courtinfo DB 관리</p>
            <h1 className="mt-2 text-3xl font-semibold">체육시설 목록</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadCourts}
              className="rounded-lg border border-[#3c3c3c] bg-[#151515] px-4 py-2 text-sm font-medium hover:bg-[#242424]"
            >
              새로고침
            </button>
            <button
              type="button"
              onClick={syncSeoulLinks}
              disabled={isSyncingSeoulLinks}
              className="rounded-lg border border-[#2C8B56] bg-[#102217] px-4 py-2 text-sm font-medium text-[#b7f7cd] hover:bg-[#183824] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSyncingSeoulLinks ? "동기화 중..." : "서울시 링크 동기화"}
            </button>
            <button
              type="button"
              onClick={startCreate}
              className="rounded-lg bg-[#4ade80] px-4 py-2 text-sm font-semibold text-black hover:bg-[#3fcf6f]"
            >
              새 시설 추가
            </button>
          </div>
        </section>

        {message ? (
          <div className="rounded-lg border border-[#23543a] bg-[#102217] px-4 py-3 text-sm text-[#b7f7cd]">
            {message}
          </div>
        ) : null}
        {error ? (
          <div className="rounded-lg border border-[#533] bg-[#211] px-4 py-3 text-sm text-[#ffd6d6]">
            {error}
          </div>
        ) : null}

        <div>
          <section className="rounded-lg border border-[#2f2f2f] bg-[#151515]">
            <div className="border-b border-[#2f2f2f] p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">목록</h2>
                <span className="text-sm text-[#a7a7a7]">{filteredCourts.length}개</span>
              </div>
              <div className="mt-3 inline-flex rounded-lg border border-[#3c3c3c] bg-black p-1">
                {([
                  ["all", "전체"],
                  ["tennis", "테니스"],
                  ["badminton", "배드민턴"],
                  ["basketball", "농구"],
                  ["futsal", "풋살"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSportFilter(value)}
                    className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
                      sportFilter === value
                        ? value === "badminton"
                          ? "bg-[#375AE6] text-white"
                          : "bg-[#2C8B56] text-white"
                        : "text-[#a7a7a7] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid gap-2 lg:grid-cols-[320px_minmax(0,1fr)]">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsRegionFilterOpen((current) => !current)}
                    className="flex w-full items-center justify-between rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-left text-sm text-white outline-none transition hover:border-[#4ade80]"
                    aria-expanded={isRegionFilterOpen}
                  >
                    <span>
                      {activeRegionFilterCount > 0
                        ? `지역 ${activeRegionFilterCount}개 선택`
                        : "전체 지역"}
                    </span>
                    <span className="text-[#8c8c8c]">▾</span>
                  </button>
                  {isRegionFilterOpen ? (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-lg border border-[#333] bg-[#111] shadow-2xl">
                      <div className="flex items-center justify-between border-b border-[#2f2f2f] px-3 py-2">
                        <p className="text-xs font-semibold text-[#cfcfcf]">지역 필터</p>
                        {activeRegionFilterCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRegions([]);
                              setSelectedCities([]);
                            }}
                            className="text-xs font-medium text-[#8c8c8c] hover:text-white"
                          >
                            지역 초기화
                          </button>
                        ) : null}
                      </div>
                      <div className="grid max-h-[360px] grid-cols-[110px_minmax(0,1fr)] overflow-hidden">
                        <div className="border-r border-[#2f2f2f] bg-black/40 p-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRegions([]);
                              setSelectedCities([]);
                            }}
                            className={`mb-1 w-full rounded-md px-2 py-2 text-left text-xs font-semibold transition ${
                              selectedRegions.length === 0
                                ? "bg-[#23412f] text-[#86efac]"
                                : "text-[#a7a7a7] hover:bg-[#1f1f1f] hover:text-white"
                            }`}
                          >
                            전체
                          </button>
                          <div className="max-h-[302px] overflow-y-auto pr-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {regionOptions.map((region) => {
                              const isSelected = selectedRegions.includes(region);
                              return (
                                <button
                                  key={region}
                                  type="button"
                                  onClick={() => toggleSelectedRegion(region)}
                                  className={`mb-1 flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-xs font-semibold transition ${
                                    isSelected
                                      ? "bg-[#23412f] text-[#86efac]"
                                      : "text-[#a7a7a7] hover:bg-[#1f1f1f] hover:text-white"
                                  }`}
                                >
                                  <span>{region}</span>
                                  {isSelected ? <span>✓</span> : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="max-h-[360px] overflow-y-auto p-2 pr-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {visibleCityRegions.map((region) => {
                            const cities = cityOptionsByRegion[region] ?? [];
                            if (cities.length === 0) return null;
                            return (
                              <div key={region} className="mb-3 last:mb-0">
                                <p className="px-1 pb-1 text-[11px] font-semibold text-[#777]">
                                  {region}
                                </p>
                                <div className="grid grid-cols-2 gap-1">
                                  {cities.map((city) => {
                                    const isSelected = selectedCities.includes(city);
                                    return (
                                      <button
                                        key={`${region}-${city}`}
                                        type="button"
                                        onClick={() => toggleSelectedCity(city)}
                                        className={`rounded-md px-2 py-2 text-left text-xs font-semibold transition ${
                                          isSelected
                                            ? "bg-[#23412f] text-[#86efac]"
                                            : "text-[#b8b8b8] hover:bg-[#1f1f1f] hover:text-white"
                                        }`}
                                      >
                                        {city}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
                <div className="flex min-w-0 gap-2">
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                    placeholder="이름, 지역, 주소, slug 검색"
                  />
                  <button
                    type="button"
                    onClick={resetListFilters}
                    className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-4 py-2 text-sm font-semibold text-[#d8d8d8] transition hover:border-[#4ade80] hover:text-white"
                  >
                    초기화
                  </button>
                </div>
              </div>
            </div>
            <div className="max-h-[calc(100vh-250px)] overflow-y-auto">
              {isLoading ? (
                <p className="p-4 text-sm text-[#a7a7a7]">불러오는 중...</p>
              ) : filteredCourts.length === 0 ? (
                <p className="p-4 text-sm text-[#a7a7a7]">표시할 시설이 없습니다.</p>
              ) : (
                <ul className="divide-y divide-[#2f2f2f]">
                  <li className="sticky top-0 z-10 grid grid-cols-[44px_minmax(0,1fr)_140px_82px] items-center gap-3 border-b border-[#2f2f2f] bg-[#151515] px-4 py-2 text-sm font-semibold text-[#a7a7a7]">
                    <input
                      type="checkbox"
                      checked={isAllFilteredChecked}
                      onChange={toggleCheckAllFilteredCourts}
                      className="h-4 w-4 rounded border-[#3c3c3c] accent-[#4ade80]"
                      aria-label="현재 목록 전체 선택"
                    />
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="min-w-0 text-left hover:text-white"
                    >
                      {renderSortLabel("시설명", "name")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSort("updated_at")}
                      className="text-left hover:text-white"
                    >
                      {renderSortLabel("업데이트날짜", "updated_at")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSort("use_or_not")}
                      className="text-left hover:text-white"
                    >
                      {renderSortLabel("노출여부", "use_or_not")}
                    </button>
                  </li>
                  {filteredCourts.map((court) => (
                    <li
                      key={court.id}
                      className={`grid grid-cols-[44px_minmax(0,1fr)] items-stretch ${
                        court.id === selectedId ? "bg-[#20281f]" : ""
                      }`}
                    >
                      <div className="flex items-center justify-center py-3 pl-4">
                        <input
                          type="checkbox"
                          checked={checkedCourtIdSet.has(court.id)}
                          onChange={() => toggleCheckedCourt(court.id)}
                          className="h-4 w-4 rounded border-[#3c3c3c] accent-[#4ade80]"
                          aria-label={`${court.basic_court_name ?? "시설"} 선택`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCourt(court)}
                        className="grid w-full grid-cols-[minmax(0,1fr)_140px_82px] items-center gap-3 px-4 py-3 text-left hover:bg-[#202020]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-white">
                            {court.basic_court_name ?? "이름 없음"}
                          </span>
                          <span className="mt-1 flex items-center gap-2 truncate text-xs text-[#a7a7a7]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                court.sport_type === "basketball"
                                  ? "bg-[#492411] text-[#E6611E]"
                                  : (court.sport_type ?? "tennis") === "badminton"
                                  ? "bg-[#253A83] text-[#AFC0FF]"
                                  : "bg-[#173522] text-[#86efac]"
                              }`}
                            >
                              {court.sport_type === "futsal" ? "풋살" : court.sport_type === "basketball" ? "농구" : (court.sport_type ?? "tennis") === "badminton" ? "배드민턴" : "테니스"}
                            </span>
                            <span className="truncate">
                              {[court.basic_region, court.basic_city].filter(Boolean).join(" ")}
                            </span>
                          </span>
                        </span>
                        <span className="text-sm text-[#cfcfcf]">
                          {formatDate(court.updated_at)}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
                            court.use_or_not
                              ? "bg-[#12351f] text-[#86efac]"
                              : "bg-[#2a2a2a] text-[#b8b8b8]"
                          }`}
                        >
                          {court.use_or_not ? "YES" : "NO"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {isFormOpen ? (
            <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-6 lg:items-center lg:overflow-hidden">
              <section className={`${dialogStyles.dialog} admin-court-dialog relative flex w-full max-w-6xl flex-col rounded-lg border border-[#2f2f2f] bg-[#151515] shadow-2xl max-lg:min-h-[calc(100vh-48px)] max-lg:overflow-visible lg:max-h-[calc(100vh-48px)] lg:overflow-hidden`}>
            <div className="flex flex-col gap-3 border-b border-[#2f2f2f] p-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  {form.id ? "시설 수정" : "시설 추가"}
                </h2>
                {form.id ? <p className="mt-1 text-xs text-[#8c8c8c]">{form.id}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {!form.id ? (
                  <button
                    type="button"
                    onClick={fetchSeoulCandidate}
                    disabled={isFetchingSeoulCandidate}
                    className="rounded-lg border border-[#3c3c3c] bg-[#151515] px-4 py-2 text-sm font-medium text-white hover:bg-[#242424] disabled:opacity-60"
                  >
                    {isFetchingSeoulCandidate ? "불러오는 중..." : "서울시 신규 1건 불러오기"}
                  </button>
                ) : null}
                {form.id ? (
                  <button
                    type="button"
                    onClick={deleteCourt}
                    disabled={isSaving}
                    className="rounded-lg border border-[#6b2d2d] bg-[#261313] px-4 py-2 text-sm font-medium text-[#ffb3b3] hover:bg-[#341818] disabled:opacity-60"
                  >
                    삭제
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-4 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a]"
                >
                  닫기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsImportPickerOpen(true);
                    setImportQuery("");
                    setMessage(null);
                    setError(null);
                  }}
                  className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-4 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a]"
                >
                  정보 불러오기
                </button>
                {form.id ? (
                  <button
                    type="button"
                    onClick={openDetailPreview}
                    className="rounded-lg border border-[#2C8B56] bg-[#102217] px-4 py-2 text-sm font-semibold text-[#86efac] hover:bg-[#173522]"
                  >
                    상세페이지
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={saveCourt}
                  disabled={isSaving}
                  className="rounded-lg bg-[#4ade80] px-5 py-2 text-sm font-semibold text-black hover:bg-[#3fcf6f] disabled:opacity-60"
                >
                  {isSaving ? "저장 중..." : "저장"}
                </button>
              </div>
            </div>

            {message ? (
              <div className="mx-4 mt-4 rounded-lg border border-[#23543a] bg-[#102217] px-4 py-3 text-sm text-[#b7f7cd]">
                {message}
              </div>
            ) : null}
            {error ? (
              <div className="mx-4 mt-4 rounded-lg border border-[#533] bg-[#211] px-4 py-3 text-sm text-[#ffd6d6]">
                {error}
              </div>
            ) : null}

            <div className="flex flex-col gap-4 p-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
              <section data-dialog-visibility className="rounded-lg border border-[#2f2f2f] bg-black p-3">
                <label className="flex min-h-[42px] items-center justify-between gap-3">
                  <span className="text-sm font-medium text-[#cfcfcf]">노출 여부</span>
                  <input
                    type="checkbox"
                    checked={Boolean(form.use_or_not)}
                    onChange={(event) => updateField("use_or_not", event.target.checked)}
                    className="custom-checkbox"
                  />
                </label>
              </section>

              <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.1fr)]">
                <aside data-dialog-preview className="rounded-lg border border-[#2f2f2f] bg-[#111] p-4 lg:min-h-0 lg:overflow-y-auto">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#4ade80]">메인 카드 미리보기</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#8c8c8c]">
                        {form.use_or_not ? "노출 YES" : "노출 NO"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsPreviewTestOpen(true)}
                        className="rounded-md border border-[#3c3c3c] bg-[#202020] px-2 py-1 text-xs font-medium text-white hover:bg-[#2a2a2a]"
                      >
                        UI 테스트
                      </button>
                    </div>
                  </div>
                  <AdminCourtPreviewCard form={form} />
                </aside>

              <div data-dialog-fields className="pr-1 lg:min-h-0 lg:overflow-y-auto">
                  <div className="flex flex-col gap-6">
              <section className="flex flex-col gap-3" aria-labelledby="court-amenities-heading">
                <h3 id="court-amenities-heading" className="border-b border-[#2f2f2f] pb-2 text-sm font-semibold text-[#4ade80]">
                  편의시설
                </h3>
                <p className="text-xs text-[#8c8c8c]">확인된 항목만 선택해주세요. 대여 가능 여부는 무료 제공 여부와 다를 수 있습니다.</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {getCourtAmenities(form.sport_type).map(({ key, label }) => {
                    const status = form.court_amenities?.find((item) => item.amenity_key === key)?.status ?? "unknown";
                    return (
                      <label key={key} className={dialogStyles.amenityRow}>
                        <span className="text-sm font-medium text-[#cfcfcf]">{label}</span>
                        <select
                          aria-label={label}
                          value={status}
                          disabled={isSaving}
                          data-status={status}
                          className={`${dialogStyles.amenityChoice} rounded-lg border px-3 py-2 text-sm`}
                          onChange={(event) => {
                            const nextStatus = event.target.value as CourtAmenityStatus;
                            setForm((current) => ({
                              ...current,
                              court_amenities: amenityFormRows(current.court_amenities, current.sport_type).map((item) =>
                                item.amenity_key === key ? { ...item, status: nextStatus } : item
                              ),
                            }));
                          }}
                        >
                          {AMENITY_STATUSES.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
                {form.sport_type === "futsal" || form.sport_type === "basketball" ? <>
                  <p className="text-xs text-[#8c8c8c]">지붕/천막은 경기 공간의 비 가림 시설이며 우천 운영을 보장하지 않습니다. 돔/그물은 경기 공간 위로 공 이탈을 막는 시설로, 측면 펜스만 있는 경우는 제외합니다.</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {FUTSAL_ENVIRONMENT_FIELDS.filter(({ key }) => key === "has_outdoor_canopy" || key === "has_outdoor_dome").map(({ key, label }) => (
                      <label key={key} className={dialogStyles.amenityRow}>
                        <span className="text-sm font-medium text-[#cfcfcf]">{label}</span>
                        <select aria-label={label} disabled={isSaving}
                          className={`${dialogStyles.amenityChoice} rounded-lg border px-3 py-2 text-sm`}
                          value={form[key] === true ? "present" : form[key] === false ? "absent" : "unknown"}
                          onChange={(event) => {
                            const value = event.target.value === "present" ? true : event.target.value === "absent" ? false : null;
                            setForm((current) => ({ ...current, [key]: value }));
                          }}>
                          {AMENITY_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                </> : null}
              </section>
              {form.sport_type === "futsal" || form.sport_type === "basketball" ? (
                <section className="flex flex-col gap-3" aria-labelledby="futsal-environment-heading">
                  <h3 id="futsal-environment-heading" className="border-b border-[#2f2f2f] pb-2 text-sm font-semibold text-[#4ade80]">실내·실외</h3>
                  <p className="text-xs text-[#8c8c8c]">확인된 실내·실외 여부만 선택해주세요. 상부 시설은 편의시설에서 별도로 선택합니다.</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {FUTSAL_ENVIRONMENT_FIELDS.filter(({ key }) => key === "has_indoor_courts" || key === "has_outdoor_courts").map(({ key, label }) => (
                      <label key={key} className={dialogStyles.amenityRow}>
                        <span className="text-sm font-medium text-[#cfcfcf]">{label}</span>
                        <select aria-label={label} disabled={isSaving}
                          className={`${dialogStyles.amenityChoice} rounded-lg border px-3 py-2 text-sm`}
                          value={form[key] === true ? "present" : form[key] === false ? "absent" : "unknown"}
                          onChange={(event) => {
                            const value = event.target.value === "present" ? true : event.target.value === "absent" ? false : null;
                            setForm((current) => ({ ...current, [key]: value }));
                          }}>
                          {AMENITY_STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                </section>
              ) : null}
              {fieldGroups.map((group) => (
                <section key={group.title} className="flex flex-col gap-3">
                  <h3 className="border-b border-[#2f2f2f] pb-2 text-sm font-semibold text-[#4ade80]">
                    {group.title}
                  </h3>
                  {group.title === "코트 정보" ? (
                    <div className="grid gap-3">
                      {(form.sport_type ?? "tennis") === "tennis" ? courtSurfaceGroups.map((surface) => (
                        <div
                          key={surface.label}
                          className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-black p-3"
                        >
                          <span className="text-sm font-medium text-[#cfcfcf]">
                            {surface.label}
                          </span>
                          <div className="grid grid-cols-2 gap-3">
                            {[
                              { label: "실내", key: surface.indoor },
                              { label: "실외", key: surface.outdoor },
                            ].map((item) => (
                              <label key={item.key} className="flex flex-col gap-2">
                                <span className="text-xs text-[#a7a7a7]">{item.label}</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={stringifyValue(form[item.key])}
                                  onChange={(event) => {
                                    if (event.target.value === "") {
                                      updateField(item.key, "");
                                      return;
                                    }

                                    updateField(
                                      item.key,
                                      String(Math.max(0, Number(event.target.value)))
                                    );
                                  }}
                                  className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      )) : (form.sport_type === "basketball" || form.sport_type === "futsal" ? SPORT_SURFACES[form.sport_type] : badmintonSurfaceGroups).map((surface) => {
                        const row = (form.court_surface_counts ?? []).find(
                          (item) => item.surface_type === surface.value
                        );
                        return (
                          <div
                            key={surface.value}
                            className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-black p-3"
                          >
                            <span className="text-sm font-medium text-[#cfcfcf]">{surface.label}</span>
                            <div className="grid grid-cols-2 gap-3">
                              {([
                                ["실내", "indoor_count"],
                                ["실외", "outdoor_count"],
                              ] as const).map(([label, key]) => (
                                <label key={key} className="flex flex-col gap-2">
                                  <span className="text-xs text-[#a7a7a7]">{label}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={String(row?.[key] ?? 0)}
                                    onChange={(event) =>
                                      updateBadmintonSurfaceCount(surface.value, key, event.target.value)
                                    }
                                    className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {group.title === "예약 정보" ? (
                        <BookingRulesEditor
                          courtId={form.id}
                          rules={form.court_booking_rules}
                          draft={ruleDraft}
                          editingRuleId={editingRuleId}
                          isSavingRule={isSavingRule}
                          isFindingSeoulLinks={isFindingSeoulRuleCandidates}
                          onStartCreate={startCreateBookingRule}
                          onStartEdit={startEditBookingRule}
                          onDelete={deleteBookingRule}
                          onCancel={cancelBookingRuleEdit}
                          onSave={saveBookingRule}
                          onChange={updateBookingRuleDraft}
                          onFindSeoulLinks={findSeoulRuleCandidates}
                        />
                      ) : null}
                      {group.fields.map((field) => {
                if (group.title === "예약 정보" && !isBookingFieldVisible(field.key)) {
                  return null;
                }

                if (field.key === "public_description" && form.sport_type !== "futsal") return null;
                const value = form[field.key];
                const isCourtCountField = courtCountFieldKeys.has(field.key);
                const showDbKey = group.title === "예약 정보";
                const hasSavedSlug = Boolean(form.id && stringifyValue(form.slug).trim());
                const isSlugField = field.key === "slug";
                const isDisabled =
                  (field.key === "basic_time_of_use_weekend_from" ||
                    field.key === "basic_time_of_use_weekend_to") &&
                  Boolean(form.time_of_use_same);
                const isInputDisabled = isDisabled || isSlugField;

                if (field.type === "textarea") {
                  return (
                    <label
                      key={field.key}
                      className={`grid w-full gap-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-start ${
                        isDisabled ? "opacity-45" : ""
                      }`}
                    >
                      <FieldLabel field={field.key === "etc_desc" && form.sport_type === "futsal" ? { ...field, label: "내부 조사 근거 (비공개)" } : field} showDbKey={showDbKey} className="pt-2" />
                      <textarea
                        value={stringifyValue(value)}
                        disabled={isInputDisabled}
                        onChange={(event) => updateField(field.key, event.target.value)}
                        rows={2}
                        className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80] disabled:cursor-not-allowed disabled:text-[#777]"
                      />
                    </label>
                  );
                }

                if (field.type === "boolean") {
                  return (
                    <label
                      key={field.key}
                      className={`grid min-h-[42px] w-full gap-3 rounded-lg border border-[#2f2f2f] bg-black px-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-center ${
                        isDisabled ? "opacity-45" : ""
                      }`}
                    >
                      <FieldLabel field={field} showDbKey={showDbKey} />
                      <input
                        type="checkbox"
                        checked={Boolean(value)}
                        disabled={isDisabled}
                        onChange={(event) => updateField(field.key, event.target.checked)}
                        className="custom-checkbox"
                      />
                    </label>
                  );
                }

                if (field.type === "select") {
                  return (
                    <label
                      key={field.key}
                      className={`grid w-full gap-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-center ${
                        isDisabled ? "opacity-45" : ""
                      }`}
                    >
                      <FieldLabel field={field} showDbKey={showDbKey} />
                      <select
                        value={stringifyValue(value)}
                        disabled={isDisabled}
                        onChange={(event) => updateField(field.key, event.target.value)}
                        className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80] disabled:cursor-not-allowed disabled:text-[#777]"
                      >
                        {field.options?.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                return (
                  <label
                    key={field.key}
                    className={
                      `${
                        isCourtCountField
                          ? "flex w-full flex-col gap-2"
                          : "grid w-full gap-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-center"
                      } ${isDisabled ? "opacity-45" : ""}`
                    }
                  >
                    <FieldLabel field={field} showDbKey={showDbKey} />
                    <span
                      className={
                        field.key === "basic_map_link" ||
                        field.key === "basic_longitude" ||
                        field.key === "booking_site_link" ||
                        field.key === "slug"
                          ? "flex w-full min-w-0 gap-2"
                          : "block w-full min-w-0"
                      }
                    >
                      <input
                        type={field.type === "number" ? "number" : field.type === "time" ? "time" : "text"}
                        min={isCourtCountField ? 0 : undefined}
                        placeholder={field.placeholder}
                        value={stringifyValue(value)}
                        disabled={isInputDisabled}
                        onChange={(event) => {
                          if (isCourtCountField && event.target.value !== "") {
                            updateField(field.key, String(Math.max(0, Number(event.target.value))));
                            return;
                          }

                          updateField(field.key, event.target.value);
                        }}
                        className="w-full min-w-0 flex-1 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80] disabled:cursor-not-allowed disabled:text-[#777]"
                      />
                      {field.key === "basic_map_link" ? (
                        <>
                        <button
                          type="button"
                          onClick={openMapLink}
                          disabled={!stringifyValue(form.basic_map_link).trim()}
                          className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          지도
                        </button>
                        <button
                          type="button"
                          onClick={findCoordinates}
                          disabled={
                            isFindingCoordinates ||
                            (!stringifyValue(form.basic_address).trim() &&
                              !stringifyValue(form.basic_court_name).trim() &&
                              !stringifyValue(form.basic_map_link).trim())
                          }
                          className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isFindingCoordinates ? "찾는 중" : "좌표 찾기"}
                        </button>
                        </>
                      ) : null}
                      {field.key === "booking_site_link" ? (
                        <button
                          type="button"
                          onClick={openReservationLink}
                          disabled={!stringifyValue(form.booking_site_link).trim()}
                          className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          이동
                        </button>
                      ) : null}
                      {field.key === "slug" ? (
                        <button
                          type="button"
                          onClick={generateSlug}
                          disabled={
                            hasSavedSlug ||
                            isGeneratingSlug ||
                            !stringifyValue(form.basic_court_name).trim()
                          }
                          className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isGeneratingSlug ? "생성 중" : "생성"}
                        </button>
                      ) : null}
                    </span>
                  </label>
                );
                      })}
                      {group.title === "예약 정보" ? (
                        <CourtFeesEditor
                          showVariants={form.sport_type === "futsal"}
                          rules={form.court_booking_rules}
                          fees={feeDrafts}
                          onAdd={addFeeDraft}
                          onChange={updateFeeDraft}
                          onFreeChange={updateFeeFree}
                          onLightingFeeSeparateChange={updateFeeLightingFeeSeparate}
                          onDelete={deleteFeeDraft}
                        />
                      ) : null}
                    </div>
                  )}
                </section>
              ))}
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#2f2f2f] pb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#4ade80]">블로그 정보</h3>
                    <p className="mt-1 text-xs text-[#8c8c8c]">
                      상세페이지에 노출할 후기 링크를 최대 3개까지 저장합니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchBlogLinksFromNaver}
                    disabled={isFetchingBlogs || !stringifyValue(form.basic_court_name).trim()}
                    className="shrink-0 rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isFetchingBlogs ? "불러오는 중..." : "블로그 불러오기"}
                  </button>
                </div>
                {isLoadingBlogLinks ? (
                  <p className="rounded-lg border border-[#2f2f2f] bg-black px-3 py-4 text-sm text-[#a7a7a7]">
                    블로그 링크를 불러오는 중...
                  </p>
                ) : (
                  <div className="grid gap-3">
                    {padBlogLinks(blogLinks).map((link, index) => (
                      <div
                        key={index}
                        className="grid gap-3 rounded-lg border border-[#2f2f2f] bg-black p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-medium text-[#cfcfcf]">
                            블로그 {index + 1}
                          </span>
                          <div className="flex shrink-0 gap-2">
                          {[
                            link.url,
                            link.title,
                            link.description,
                            link.thumbnail_url,
                            link.source,
                          ].some((value) => stringifyValue(value).trim()) ? (
                            <button
                              type="button"
                              onClick={() => clearBlogLink(index)}
                              className="rounded-lg border border-[#5a2d2d] bg-[#241313] px-3 py-1.5 text-xs font-medium text-[#ffb3b3] hover:bg-[#341818]"
                            >
                              삭제
                            </button>
                          ) : null}
                          {link.url ? (
                            <button
                              type="button"
                              onClick={() => window.open(stringifyValue(link.url), "_blank", "noopener,noreferrer")}
                              className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2a2a2a]"
                            >
                              열기
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => fetchAlternativeBlogLink(index)}
                            disabled={
                              fetchingBlogIndex === index ||
                              isFetchingBlogs ||
                              !stringifyValue(form.basic_court_name).trim()
                            }
                            className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {fetchingBlogIndex === index ? "불러오는 중..." : "다른 글 불러오기"}
                          </button>
                          </div>
                        </div>
                        <label className="grid gap-2">
                          <span className="text-xs text-[#a7a7a7]">URL</span>
                          <input
                            value={stringifyValue(link.url)}
                            onChange={(event) => updateBlogLink(index, "url", event.target.value)}
                            className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                            placeholder="https://..."
                          />
                        </label>
                        <label className="grid gap-2">
                          <span className="text-xs text-[#a7a7a7]">제목</span>
                          <input
                            value={stringifyValue(link.title)}
                            onChange={(event) => updateBlogLink(index, "title", event.target.value)}
                            className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                          />
                        </label>
                        <label className="grid gap-2">
                          <span className="text-xs text-[#a7a7a7]">설명</span>
                          <textarea
                            value={stringifyValue(link.description)}
                            onChange={(event) =>
                              updateBlogLink(index, "description", event.target.value)
                            }
                            rows={2}
                            className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                          />
                        </label>
                        <div className="grid gap-3 md:grid-cols-2">
                          <label className="grid gap-2">
                            <span className="text-xs text-[#a7a7a7]">썸네일 URL</span>
                            <input
                              value={stringifyValue(link.thumbnail_url)}
                              onChange={(event) =>
                                updateBlogLink(index, "thumbnail_url", event.target.value)
                              }
                              className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                            />
                          </label>
                          <label className="grid gap-2">
                            <span className="text-xs text-[#a7a7a7]">출처</span>
                            <input
                              value={stringifyValue(link.source)}
                              onChange={(event) => updateBlogLink(index, "source", event.target.value)}
                              className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
                  </div>
                </div>
              </div>
            </div>
            {isPreviewTestOpen ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/75 px-4">
                <section className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#2f2f2f] bg-[#151515] shadow-2xl">
                  <div className="flex items-center justify-between gap-3 border-b border-[#2f2f2f] p-4">
                    <div>
                      <h3 className="text-lg font-semibold">메인 카드 UI 테스트</h3>
                      <p className="mt-1 text-xs text-[#8c8c8c]">
                        저장과 무관하게 현재 입력값과 새 예약 규칙 표시 방식을 크게 확인합니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPreviewTestOpen(false)}
                      className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a]"
                    >
                      닫기
                    </button>
                  </div>
                  <div className="overflow-y-auto p-5">
                    <div className="mb-4 flex flex-wrap gap-2">
                      {(Object.keys(rulePreviewModeLabels) as RulePreviewMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPreviewTestMode(mode)}
                          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                            previewTestMode === mode
                              ? "bg-[#4ade80] text-black"
                              : "bg-[#202020] text-[#a7a7a7] hover:text-white"
                          }`}
                        >
                          {rulePreviewModeLabels[mode]}
                        </button>
                      ))}
                    </div>

                    <AdminCourtPreviewTestCard form={form} previewMode={previewTestMode} />

                    <div className="mt-4 grid gap-3 md:grid-cols-3">
                      <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
                        <h4 className="text-sm font-semibold text-white">전체형</h4>
                        <p className="mt-2 text-xs leading-relaxed text-[#a7a7a7]">
                          규칙을 모두 보여줘서 누락이 없습니다. 3개까지는 명확하지만, 4개 이상부터
                          카드 높이가 커집니다.
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#2C8B56] bg-[#07140c] p-3">
                        <h4 className="text-sm font-semibold text-[#86efac]">묶음형 추천</h4>
                        <p className="mt-2 text-xs leading-relaxed text-[#a7a7a7]">
                          같은 오픈 시각을 구민/시민/주민/전체 태그로 묶습니다. 우선순위가 여러
                          개인 4~6개 규칙에서 가장 덜 답답합니다.
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#2f2f2f] bg-black p-3">
                        <h4 className="text-sm font-semibold text-white">압축형</h4>
                        <p className="mt-2 text-xs leading-relaxed text-[#a7a7a7]">
                          카드 높이를 가장 잘 지킵니다. 대신 일부 규칙은 +N개로 숨겨져 상세페이지나
                          별도 펼침이 필요합니다.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 rounded-lg border border-[#2f2f2f] bg-black p-3 text-xs leading-relaxed text-[#a7a7a7]">
                      6건처럼 구민, 시민, 전체가 여러 회차로 나뉘는 경우는 “자격별 6줄”보다
                      “같은 날짜/시간끼리 묶음”이 더 좋아 보입니다. 예를 들면 1차 오픈 행에
                      구민/시민 태그를 붙이고, 2차 오픈 행에 전체 태그를 붙이는 방식입니다.
                    </div>
                  </div>
                </section>
              </div>
            ) : null}
            {isSeoulRuleCandidateOpen ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 px-4">
                <section className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#2f2f2f] bg-[#151515] shadow-2xl">
                  <div className="flex items-center justify-between gap-3 border-b border-[#2f2f2f] p-4">
                    <div>
                      <h3 className="text-lg font-semibold">서울시 예약 링크 찾기</h3>
                      <p className="mt-1 text-xs text-[#8c8c8c]">
                        같은 테니스장으로 보이는 서울시 예약 페이지를 기존 규칙에 연결하거나 새 규칙으로 추가합니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSeoulRuleCandidateOpen(false)}
                      className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a]"
                    >
                      닫기
                    </button>
                  </div>
                  <div className="overflow-y-auto p-4">
                    {seoulRuleCandidates.length === 0 ? (
                      <p className="rounded-lg border border-[#2f2f2f] bg-black px-4 py-6 text-sm text-[#a7a7a7]">
                        찾은 서울시 예약 링크 후보가 없습니다.
                      </p>
                    ) : (
                      <div className="grid gap-3">
                        {seoulRuleCandidates.map((candidate) => (
                          <article
                            key={`${candidate.serviceId ?? candidate.serviceUrl}-${candidate.serviceName}`}
                            className="rounded-lg border border-[#2f2f2f] bg-black p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <h4 className="break-keep text-sm font-semibold text-white">
                                  {candidate.serviceName}
                                </h4>
                                <p className="mt-2 text-xs leading-relaxed text-[#a7a7a7]">
                                  {[candidate.areaName, candidate.placeName]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="rounded-md bg-[#1c1c1c] px-2 py-1 text-xs text-[#a7a7a7]">
                                  점수 {candidate.score}
                                </span>
                                {candidate.serviceUrl ? (
                                  <a
                                    href={candidate.serviceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-xs font-medium text-white hover:bg-[#2a2a2a]"
                                  >
                                    열기
                                  </a>
                                ) : null}
                              </div>
                            </div>

                            <dl className="mt-3 grid gap-2 text-xs text-[#cfcfcf] md:grid-cols-2">
                              <div>
                                <dt className="text-[#777]">접수기간</dt>
                                <dd className="mt-1">{candidate.receptionPeriod || "-"}</dd>
                              </div>
                              <div>
                                <dt className="text-[#777]">이용기간</dt>
                                <dd className="mt-1">{candidate.usePeriod || "-"}</dd>
                              </div>
                              <div>
                                <dt className="text-[#777]">추천 차수명</dt>
                                <dd className="mt-1">{candidate.bookingRoundLabel || "-"}</dd>
                              </div>
                              <div>
                                <dt className="text-[#777]">추천 예약 대상 기간</dt>
                                <dd className="mt-1">{candidate.usagePeriodLabel || "-"}</dd>
                              </div>
                            </dl>

                            <div className="mt-4 flex flex-wrap gap-2">
                              {sortBookingRules(form.court_booking_rules).map((rule) => (
                                <button
                                  key={rule.id}
                                  type="button"
                                  onClick={() => applySeoulRuleCandidate(candidate, rule)}
                                  disabled={isApplyingSeoulRuleCandidate}
                                  className="rounded-lg border border-[#335c43] bg-[#07140c] px-3 py-2 text-xs font-semibold text-[#86efac] hover:bg-[#0b1f12] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {formatRuleDisplayText(rule.booking_round_label) ||
                                    formatRuleDisplayText(rule.label) ||
                                    formatRuleEligibility(rule.eligibility)}
                                  에 연결
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => applySeoulRuleCandidate(candidate)}
                                disabled={isApplyingSeoulRuleCandidate}
                                className="rounded-lg bg-[#4ade80] px-3 py-2 text-xs font-semibold text-black hover:bg-[#3fcf6f] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                새 규칙으로 추가
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            ) : null}
            {isImportPickerOpen ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 px-4">
                <section className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#2f2f2f] bg-[#151515] shadow-2xl">
                  <div className="flex items-center justify-between gap-3 border-b border-[#2f2f2f] p-4">
                    <div>
                      <h3 className="text-lg font-semibold">정보 불러오기</h3>
                      <p className="mt-1 text-xs text-[#8c8c8c]">
                        테니스장명과 slug는 유지하고 나머지 정보만 가져옵니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsImportPickerOpen(false)}
                      className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a]"
                    >
                      닫기
                    </button>
                  </div>
                  <div className="border-b border-[#2f2f2f] p-4">
                    <input
                      value={importQuery}
                      onChange={(event) => setImportQuery(event.target.value)}
                      className="w-full min-w-0 rounded-lg border border-[#3c3c3c] bg-black px-3 py-2 text-sm text-white outline-none focus:border-[#4ade80]"
                      placeholder="이름, 지역, 주소, slug 검색"
                    />
                  </div>
                  <div className="overflow-y-auto">
                    {importPickerCourts.length === 0 ? (
                      <p className="p-4 text-sm text-[#a7a7a7]">불러올 테니스장이 없습니다.</p>
                    ) : (
                      <ul className="divide-y divide-[#2f2f2f]">
                        {importPickerCourts.map((court) => (
                          <li key={court.id}>
                            <button
                              type="button"
                              onClick={() => importCourtDetails(court)}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#202020]"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-white">
                                  {court.basic_court_name ?? "이름 없음"}
                                </span>
                                <span className="mt-1 block truncate text-xs text-[#a7a7a7]">
                                  {[court.basic_region, court.basic_city, court.basic_address]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </span>
                              <span
                                className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
                                  court.use_or_not
                                    ? "bg-[#12351f] text-[#86efac]"
                                    : "bg-[#2a2a2a] text-[#b8b8b8]"
                                }`}
                              >
                                {court.use_or_not ? "YES" : "NO"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              </div>
            ) : null}
              </section>
            </div>
          ) : null}
        </div>
        {checkedCourtIds.length > 0 ? (
          <div className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#3c3c3c] bg-[#111] px-4 py-3 shadow-2xl">
            <span className="whitespace-nowrap text-sm font-semibold text-white">
              {checkedCourtIds.length}개 선택
            </span>
            <div className="h-5 w-px bg-[#333]" />
            <button
              type="button"
              onClick={() => updateCheckedCourtsVisibility(true)}
              disabled={isBulkUpdating}
              className="rounded-lg bg-[#4ade80] px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#3fcf6f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              YES로 변경
            </button>
            <button
              type="button"
              onClick={() => updateCheckedCourtsVisibility(false)}
              disabled={isBulkUpdating}
              className="rounded-lg border border-[#4a2a2a] bg-[#241616] px-4 py-2 text-sm font-semibold text-[#ffb4b4] transition hover:border-[#7f3d3d] hover:bg-[#321b1b] disabled:cursor-not-allowed disabled:opacity-60"
            >
              NO로 변경
            </button>
            <button
              type="button"
              onClick={() => setCheckedCourtIds([])}
              disabled={isBulkUpdating}
              className="rounded-lg border border-[#3c3c3c] bg-[#202020] px-3 py-2 text-sm font-medium text-[#d8d8d8] transition hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              선택 해제
            </button>
          </div>
        ) : null}
      </div>
  );
}
