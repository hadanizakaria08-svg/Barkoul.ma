import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { canPublishCargo, filterCargos, matchesGoodsCategory, normalizeCargoDraft, TRUCK_TYPES, BUS_TYPES, validateCargoDraft, type Cargo, type CargoDraft, type ProfileRole } from "@barkoul/domain";
import { getCurrentProfileRole, getSupabase, listOpenCargos, publishCargo } from "@barkoul/data";
import AdminRoom from "./AdminRoom";
import Workspace from "./Workspace";
import { meetsBarkoulPasswordPolicy } from "./security/pwned-password";
import { authErrorMessage, clearAuthCooldown, getAuthCooldownRemaining, isAuthRateLimitError, startAuthCooldown } from "./security/auth-guard";

const initialDraft: CargoDraft = {
  title: "", origin_city: "", destination_city: "", goods_type: "",
  weight_text: "", truck_type: "", loading_date: "", offered_price_mad: null, notes: ""
};


/* approved-category-grid is retired in favor of the simpler vehicle-category-grid. */
// شحنات أخرى remain available through the free-text goods field, without another homepage card.
const VEHICLE_GROUPS = [
  {
    key: "large", title: "شاحنات كبيرة", subtitle: "للحمولات الثقيلة والمسافات الطويلة",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Volvo_FH_%282024%29.jpg/960px-Volvo_FH_%282024%29.jpg",
    types: [
      { name: "شاحنة كبيرة", detail: "حمولات كبيرة • نقل بين المدن" },
      { name: "جرار ومقطورة", detail: "حمولات ثقيلة • مقطورة طويلة" },
      { name: "شاحنة تبريد", detail: "مواد غذائية • تحكم في الحرارة" },
      { name: "شاحنة مسطحة", detail: "حديد ومعدات • تحميل علوي" },
      { name: "شاحنة مغطاة", detail: "بضائع محمية • غطاء مقاوم للعوامل" },
      { name: "شاحنة بصندوق مغلق", detail: "بضائع متنوعة • صندوق محكم" },
      { name: "شاحنة قلاب", detail: "رمل وحصى • تفريغ هيدروليكي" },
      { name: "شاحنة صهريج", detail: "سوائل ومواد سائبة • خزان مخصص" }
    ]
  },
  {
    key: "truck", title: "شاحنات", subtitle: "للنقل المتوسط والتوصيل داخل المدن",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg",
    types: [
      { name: "شاحنة متوسطة", detail: "حمولة متوسطة • توزيع جهوي" },
      { name: "شاحنة صغيرة", detail: "حمولات خفيفة • شوارع المدن" },
      { name: "شاحنة صغيرة بصندوق مغلق", detail: "أثاث وطرود • حماية من المطر" },
      { name: "شاحنة صغيرة سطحة", detail: "معدات ومواد • منصة مفتوحة" },
      { name: "شاحنة صغيرة مغطاة", detail: "بضائع عامة • غطاء واقٍ" },
      { name: "شاحنة صغيرة مبردة", detail: "مواد طازجة • تبريد أثناء النقل" },
      { name: "بيك أب", detail: "نقل سريع • حمولة محدودة" },
      { name: "شاحنة صغيرة قلاب", detail: "مواد البناء • تفريغ خلفي" }
    ]
  },
  {
    key: "bus", title: "الحافلات", subtitle: "حافلة لنقل الركاب بمختلف المسافات",
    image: "https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg",
    types: [
      { name: "حافلة سياحية", detail: "رحلات سياحية • مقاعد مريحة" },
      { name: "حافلة بين المدن", detail: "خطوط طويلة • نقل بين المدن" },
      { name: "حافلة النقل الحضري", detail: "تنقل يومي • محطات متعددة" },
      { name: "حافلة مدرسية", detail: "نقل التلاميذ • رحلات منظمة" },
      { name: "حافلة نقل العمال", detail: "نقل جماعي • رحلات العمل" },
      { name: "حافلة صغيرة (ميني باص)", detail: "مجموعات صغيرة • مرونة في التنقل" }
    ]
  }
] as const;

function vehiclePhoto(type: string): string {
  const photos: Record<string, string> = {
    "شاحنة كبيرة": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Volvo_FH_%282024%29.jpg/960px-Volvo_FH_%282024%29.jpg",
    "جرار ومقطورة": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Volvo_FH_Gas_Powered_2023.jpg/960px-Volvo_FH_Gas_Powered_2023.jpg",
    "شاحنة تبريد": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg/960px-2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg",
    "شاحنة مسطحة": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/International_MV_Flatbed_Truck_Roseville_2025.jpg/960px-International_MV_Flatbed_Truck_Roseville_2025.jpg",
    "شاحنة مغطاة": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg/960px-DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg",
    "شاحنة بصندوق مغلق": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg",
    "شاحنة قلاب": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/FAW_Tiger_V_4x2_dump_truck.jpg/960px-FAW_Tiger_V_4x2_dump_truck.jpg",
    "شاحنة صهريج": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/Tanker_truck_washing_Martinkyl%C3%A4ntie_in_April_2024.jpg/960px-Tanker_truck_washing_Martinkyl%C3%A4ntie_in_April_2024.jpg",
    "شاحنة متوسطة": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg/960px-DAF_XB%2C_IAA_2024%2C_Hanover_%28P1190880%29.jpg",
    "شاحنة صغيرة": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg",
    "شاحنة صغيرة بصندوق مغلق": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg",
    "شاحنة صغيرة سطحة": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/International_MV_Flatbed_Truck_Roseville_2025.jpg/960px-International_MV_Flatbed_Truck_Roseville_2025.jpg",
    "شاحنة صغيرة مغطاة": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg",
    "شاحنة صغيرة مبردة": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg/960px-2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White%2C_Front_Right%2C_07-13-2023.jpg",
    "بيك أب": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg/960px-Moscow%2C_Hyundai_PorterII%2C_July_2025_02.jpg",
    "شاحنة صغيرة قلاب": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/FAW_Tiger_V_4x2_dump_truck.jpg/960px-FAW_Tiger_V_4x2_dump_truck.jpg",
    "حافلة سياحية": "https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg",
    "حافلة بين المدن": "https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg",
    "حافلة النقل الحضري": "https://commons.wikimedia.org/wiki/Special:FilePath/Superbus_Golden_Dragon_electric_city_bus.jpg?width=960",
    "حافلة مدرسية": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_County_New_Breeze_2025.jpg?width=960",
    "حافلة نقل العمال": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_HD50s_GT_Class_2_Modern_Mini_Bus_2025.jpg?width=960",
    "حافلة صغيرة (ميني باص)": "https://commons.wikimedia.org/wiki/Special:FilePath/Hyundai_H350_Solati_2025.jpg?width=960"
  };
  return photos[type] || (type.includes("حافلة") ? photos["حافلة سياحية"] : photos["شاحنة كبيرة"]);
}

function categoryArtwork(kind: "cans" | "plastic" | "paper" | "appliances" | "tractor" | "excavator" | "bricks" | "gravel" | "pipes" | "boxes" | "special" | "generator" | "frozen" | "cement" | "smallTruck" | "bus") {
  const drawings: Record<typeof kind, string> = {
    cans: '<rect x="82" y="76" width="66" height="142" rx="12" fill="#e6f2fb" stroke="#1265a5" stroke-width="8"/><path d="M82 96h66M82 195h66" stroke="#1265a5" stroke-width="7"/><rect x="165" y="104" width="55" height="114" rx="11" fill="#ffd66b" stroke="#b87818" stroke-width="8"/><path d="M165 123h55M165 195h55" stroke="#b87818" stroke-width="7"/><path d="M101 130h28M101 151h28M181 153h22" stroke="#168be2" stroke-width="7" stroke-linecap="round"/>',
    plastic: '<path d="M105 66h52v27l15 19v104q0 13-13 13h-57q-13 0-13-13V112l16-19Z" fill="#d9f2ff" stroke="#0878bd" stroke-width="8" stroke-linejoin="round"/><path d="M111 66V48h40v18M93 145h78M107 169h50" fill="none" stroke="#0878bd" stroke-width="8" stroke-linecap="round"/><path d="m185 94 22 8-11 18M203 104q25 31-1 59M78 191l-21-7 9-19M58 183q-25-30 1-58" fill="none" stroke="#18a66a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
    paper: '<path d="M65 112 128 77l68 35-66 38Z" fill="#f4d69c" stroke="#9a6a2c" stroke-width="7" stroke-linejoin="round"/><path d="M65 112v82l65 39v-83Z" fill="#dba968" stroke="#9a6a2c" stroke-width="7" stroke-linejoin="round"/><path d="M130 150v83l66-39v-82Z" fill="#c88d4d" stroke="#9a6a2c" stroke-width="7" stroke-linejoin="round"/><path d="m91 98 65 37M94 175l22 13M148 183l27-16" stroke="#fff0cf" stroke-width="7" stroke-linecap="round"/>',
    appliances: '<rect x="65" y="52" width="83" height="177" rx="12" fill="#f8fbff" stroke="#47708f" stroke-width="8"/><path d="M65 131h83M132 74v38M132 151v56" stroke="#47708f" stroke-width="7" stroke-linecap="round"/><rect x="165" y="103" width="73" height="126" rx="12" fill="#d9e8f4" stroke="#47708f" stroke-width="8"/><circle cx="201" cy="170" r="25" fill="#b6d8ed" stroke="#47708f" stroke-width="7"/><circle cx="201" cy="170" r="9" fill="#fff"/>',
    tractor: '<circle cx="92" cy="196" r="39" fill="#27384a" stroke="#172a3b" stroke-width="7"/><circle cx="92" cy="196" r="17" fill="#dce8ef"/><circle cx="202" cy="201" r="25" fill="#27384a" stroke="#172a3b" stroke-width="7"/><circle cx="202" cy="201" r="10" fill="#dce8ef"/><path d="M72 146h113l20 31H69Z" fill="#f2b82c" stroke="#8a5b0a" stroke-width="8" stroke-linejoin="round"/><path d="M114 144V91h53l23 55" fill="#e7f5ff" stroke="#8a5b0a" stroke-width="8" stroke-linejoin="round"/><path d="M123 101h35v35h-35Z" fill="#9ed7f5"/><path d="M55 177h-22v-18h32" fill="none" stroke="#8a5b0a" stroke-width="8" stroke-linecap="round"/>',
    excavator: '<path d="M83 174h108l-12 37H91Z" fill="#f2b82c" stroke="#8b5b0b" stroke-width="8" stroke-linejoin="round"/><path d="M91 211h112" stroke="#283b4c" stroke-width="15" stroke-linecap="round"/><circle cx="112" cy="211" r="10" fill="#d9e7ef"/><circle cx="181" cy="211" r="10" fill="#d9e7ef"/><path d="M122 170v-53h49l19 53" fill="#f8c947" stroke="#8b5b0b" stroke-width="8" stroke-linejoin="round"/><path d="M133 126h28v31h-28Z" fill="#bfe7fa"/><path d="M171 121 206 82l28 12-35 49M232 94l16-15 13 15-17 17" fill="none" stroke="#e3a51b" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>',
    bricks: '<path d="M55 100h88v42H55Z M157 100h88v42h-88Z M105 151h88v42h-88Z M55 202h88v42H55Z M157 202h88v42h-88Z" fill="#c96e43" stroke="#8b4328" stroke-width="7" stroke-linejoin="round"/><path d="M55 121h88M157 121h88M105 172h88M55 223h88M157 223h88" stroke="#f3b18d" stroke-width="6"/>',
    gravel: '<path d="M38 220q24-58 60-70 19-45 49-28 31-49 59-14 33-5 55 48l17 64Z" fill="#c6a77b" stroke="#8c765a" stroke-width="7" stroke-linejoin="round"/><g fill="#e8d5b7" stroke="#9c8769" stroke-width="4"><ellipse cx="76" cy="205" rx="17" ry="12"/><ellipse cx="111" cy="181" rx="15" ry="11"/><ellipse cx="145" cy="211" rx="19" ry="13"/><ellipse cx="181" cy="175" rx="17" ry="12"/><ellipse cx="216" cy="210" rx="18" ry="13"/><ellipse cx="156" cy="151" rx="13" ry="10"/><ellipse cx="91" cy="224" rx="12" ry="9"/></g>',
    pipes: '<g stroke="#356783" stroke-width="8"><path d="M55 104h160v46H55Z" fill="#9ec6df"/><ellipse cx="55" cy="127" rx="18" ry="23" fill="#dff2ff"/><ellipse cx="215" cy="127" rx="18" ry="23" fill="#6f9db9"/><path d="M84 174h145v46H84Z" fill="#b7d7e9"/><ellipse cx="84" cy="197" rx="18" ry="23" fill="#eaf7ff"/><ellipse cx="229" cy="197" rx="18" ry="23" fill="#6f9db9"/></g><g fill="none" stroke="#fff" stroke-width="6"><ellipse cx="55" cy="127" rx="8" ry="13"/><ellipse cx="84" cy="197" rx="8" ry="13"/></g>',
    boxes: '<path d="M42 137 102 104l61 33-61 34Z" fill="#f1d29d" stroke="#9a6b32" stroke-width="7" stroke-linejoin="round"/><path d="M42 137v69l60 35v-70Z" fill="#d8a968" stroke="#9a6b32" stroke-width="7" stroke-linejoin="round"/><path d="M102 171v70l61-35v-69Z" fill="#c58c4c" stroke="#9a6b32" stroke-width="7" stroke-linejoin="round"/><path d="m102 104 20-11 61 33-20 11M183 126v66l-20 14" fill="#f7dfb7" stroke="#9a6b32" stroke-width="7" stroke-linejoin="round"/><path d="m102 171 20-12 61 33-20 12Z" fill="#e6bd82" stroke="#9a6b32" stroke-width="6" stroke-linejoin="round"/>',
    special: '<rect x="56" y="105" width="188" height="112" rx="13" fill="#e5f3fb" stroke="#356783" stroke-width="8"/><path d="M56 142h188M94 105v112M206 105v112" stroke="#356783" stroke-width="7"/><path d="m150 139 10 20 22 3-16 15 4 22-20-11-20 11 4-22-16-15 22-3Z" fill="#ffd24a" stroke="#9b6c0d" stroke-width="5" stroke-linejoin="round"/><path d="M72 88h156" stroke="#168be2" stroke-width="8" stroke-linecap="round"/>',
    generator: '<rect x="62" y="105" width="176" height="116" rx="13" fill="#dce9f2" stroke="#34566e" stroke-width="8"/><path d="M62 135h176M82 158h76v42H82Z" fill="#8fb1c7" stroke="#34566e" stroke-width="6"/><circle cx="188" cy="178" r="17" fill="#ffd24a" stroke="#34566e" stroke-width="6"/><path d="M91 105V83h118v22M92 221v16M208 221v16" stroke="#34566e" stroke-width="8" stroke-linecap="round"/><path d="M100 169h38M100 184h38" stroke="#eaf6ff" stroke-width="5" stroke-linecap="round"/>',
    frozen: '<rect x="57" y="124" width="186" height="94" rx="12" fill="#e6f6ff" stroke="#4384ad" stroke-width="8"/><path d="M57 153h186M91 124v94M207 124v94" stroke="#4384ad" stroke-width="6"/><path d="M150 57v52M124 83h52M132 65l36 36M168 65l-36 36" stroke="#1596d1" stroke-width="8" stroke-linecap="round"/><path d="m150 57 0-16M124 83l-15 0M176 83h15M132 65l-12-12M168 65l12-12M132 101l-12 12M168 101l12 12" stroke="#1596d1" stroke-width="6" stroke-linecap="round"/>',
    cement: '<path d="M74 113q0-16 16-16h120q16 0 16 16v110H74Z" fill="#e9edf0" stroke="#657786" stroke-width="8"/><path d="M74 142h152M74 195h152" stroke="#a6b2bc" stroke-width="6"/><path d="M110 97 126 75h48l16 22" fill="#d7e0e7" stroke="#657786" stroke-width="7" stroke-linejoin="round"/><rect x="117" y="151" width="66" height="29" rx="7" fill="#fff" stroke="#657786" stroke-width="5"/><path d="M128 165h44" stroke="#1596d1" stroke-width="6" stroke-linecap="round"/>',
    bus: '<rect x="38" y="70" width="224" height="145" rx="24" fill="#168be2" stroke="#155b91" stroke-width="8"/><path d="M55 91h190v62H55Z" fill="#d9efff" stroke="#155b91" stroke-width="6"/><path d="M103 92v60M151 92v60M199 92v60" stroke="#155b91" stroke-width="5"/><path d="M48 170h204" stroke="#fff" stroke-width="8"/><circle cx="88" cy="218" r="22" fill="#263d52" stroke="#fff" stroke-width="7"/><circle cx="212" cy="218" r="22" fill="#263d52" stroke="#fff" stroke-width="7"/><path d="M65 185h170" stroke="#f5c84b" stroke-width="8"/>',
    smallTruck: '<path d="M38 105h125v92H38Z" fill="#e8f4fc" stroke="#155b91" stroke-width="8" stroke-linejoin="round"/><path d="M163 133h48l43 42v22h-91Z" fill="#168be2" stroke="#155b91" stroke-width="8" stroke-linejoin="round"/><path d="M179 142h28l29 31h-57Z" fill="#c9eaff"/><path d="M38 197h216" stroke="#155b91" stroke-width="9" stroke-linecap="round"/><circle cx="91" cy="205" r="22" fill="#263d52" stroke="#fff" stroke-width="7"/><circle cx="91" cy="205" r="8" fill="#cfe3f2"/><circle cx="211" cy="205" r="22" fill="#263d52" stroke="#fff" stroke-width="7"/><circle cx="211" cy="205" r="8" fill="#cfe3f2"/><path d="M56 126h89M56 151h89M56 176h89" stroke="#78add0" stroke-width="6" stroke-linecap="round"/>',
  };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 280"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eff8ff"/><stop offset="1" stop-color="#dceeff"/></linearGradient></defs><rect width="300" height="280" rx="24" fill="url(#bg)"/><circle cx="244" cy="48" r="20" fill="#fff" opacity=".65"/><path d="M0 238q75-26 150 0t150 0v42H0Z" fill="#c5e2f5"/>' + drawings[kind] + '</svg>';
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}


function hasRecoveryMarker(): boolean {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return query.get("auth") === "recovery"
    || query.get("type") === "recovery"
    || window.location.hash === "#recovery"
    || hash.get("type") === "recovery";
}

function clearRecoveryMarker(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("auth");
  url.hash = "";
  window.history.replaceState({}, document.title, url.pathname + url.search);
}

const todayLocal = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"), String(now.getDate()).padStart(2,"0")].join("-");
};

function isPasskeyOriginConfigured(): boolean {
  // Supabase WebAuthn is currently configured for this exact HTTPS origin.
  // Do not start a browser ceremony from preview/custom domains.
  return window.isSecureContext
    && window.location.origin === "https://hadanizakaria08-svg.github.io";
}

function passkeyOriginNotice(): string {
  return "الدخول بالبصمة متوقف مؤقتاً على هذا النطاق لتجنب خطأ WebAuthn. استخدم البريد وكلمة المرور؛ سيُعاد تفعيله بعد تثبيت النطاق النهائي وضبطه في Supabase.";
}

function passkeyErrorMessage(error: unknown): string {
  const e = error as { code?: string; error_code?: string; message?: string; name?: string };
  const code = String(e?.code ?? e?.error_code ?? "").toLowerCase();
  const message = String(e?.message ?? "").toLowerCase();

  if (code === "passkey_disabled") return "الدخول بمفتاح المرور غير مفعّل في إعدادات المشروع. استخدم البريد وكلمة المرور حالياً.";
  if (code === "webauthn_credential_exists") return "مفتاح المرور مسجل بالفعل لهذا الحساب على هذا الجهاز.";
  if (code === "webauthn_credential_not_found") return "لم يُعثر على مفتاح مرور مسجل لهذا الحساب. ادخل بالبريد وكلمة المرور ثم سجّل مفتاحاً جديداً من هذا الموقع.";
  if (code === "webauthn_challenge_expired" || code === "webauthn_challenge_not_found") return "انتهت صلاحية طلب التحقق. أعد المحاولة مرة واحدة، أو استخدم البريد وكلمة المرور.";
  if (code === "webauthn_verification_failed") return "تعذر مطابقة مفتاح المرور مع هذا الموقع. قد يكون المفتاح مسجلاً على نطاق آخر؛ ادخل بكلمة المرور وسجّل مفتاحاً جديداً على عنوان Barkoul.ma الحالي.";
  if (code === "email_not_confirmed") return "أكد بريدك الإلكتروني أولاً قبل استخدام مفتاح المرور.";
  if (code === "user_banned") return "هذا الحساب موقوف حالياً. تواصل مع الإدارة.";
  if (code.includes("cancel") || code === "error_ceremony_aborted" || message.includes("cancel")) return "أُلغيت عملية التحقق. يمكنك إعادة المحاولة أو الدخول بالبريد وكلمة المرور.";
  if (e?.name === "NotAllowedError") return "لم يكتمل التحقق: ربما لا يوجد مفتاح مسجل لهذا النطاق، أو أُلغيت العملية/انتهت مهلتها. استخدم البريد وكلمة المرور ثم سجّل مفتاحاً جديداً من عنوان الموقع نفسه.";
  if (message.includes("not supported") || e?.name === "NotSupportedError") return "هذا المتصفح أو الجهاز لا يدعم مفاتيح المرور. افتح الموقع في Chrome محدّثاً عبر HTTPS.";
  if (message.includes("secure context") || e?.name === "SecurityError") return "رفض المتصفح نطاق مفتاح المرور. يجب أن يطابق نطاق الاعتماد إعدادات WebAuthn في Supabase وأن يُفتح الموقع عبر HTTPS.";
  return "تعذر إتمام مفتاح المرور. استخدم البريد وكلمة المرور مؤقتاً. إذا استمر الخطأ، سجّل مفتاحاً جديداً على نطاق Barkoul.ma الحالي بعد ضبط إعدادات WebAuthn.";
}



function BrandTruck() {
  return <svg className="brand-truck" viewBox="0 0 180 108" role="img" aria-label="شاحنة Barkoul.ma" focusable="false">
    <path d="M10 22h91a8 8 0 0 1 8 8v49H10a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8Z" fill="#168be2" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M109 47h30l25 25v7h-55Z" fill="#ffd24a" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M119 54h17l17 18h-34Z" fill="#eaf6ff" stroke="currentColor" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M20 34h70M20 48h55" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".9"/>
    <path d="M2 80h170" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/>
    <circle cx="43" cy="84" r="14" fill="#fff" stroke="currentColor" strokeWidth="6"/>
    <circle cx="43" cy="84" r="5" fill="#168be2"/>
    <circle cx="139" cy="84" r="14" fill="#fff" stroke="currentColor" strokeWidth="6"/>
    <circle cx="139" cy="84" r="5" fill="#168be2"/>
    <path d="M7 12h34" stroke="#ffd24a" strokeWidth="6" strokeLinecap="round"/>
  </svg>;
}

function MoroccoMark() {
  return <img
    className="morocco-mark"
    src="https://upload.wikimedia.org/wikipedia/commons/d/d1/Morocco_full_map.svg"
    alt="خريطة المغرب كاملة"
    loading="eager"
    decoding="async"
    fetchPriority="high"
  />;
}

export default function App() {
  // Always share the public entry page, not a temporary preview or an internal route.
  const shareUrl = `${window.location.origin}${window.location.pathname}#entry-account`;
  const shareText = "اكتشف منصة Barkoul.ma لربط أصحاب البضائع بسائقي الشاحنات";
  const shareBarkoulToPlatform = async (platformUrl: string) => {
    const shareData = { title: "Barkoul.ma", text: shareText, url: shareUrl };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
        window.open(platformUrl, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        try { await navigator.clipboard.writeText(`${shareText} ${shareUrl}`); } catch {}
        window.open(platformUrl, "_blank", "noopener,noreferrer");
      }
    }
  };
  const shareBarkoulToInstagram = async () => {
    const shareData = {
      title: "Barkoul.ma",
      text: shareText,
      url: shareUrl
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
      }
    }
  };
  useEffect(() => { window.dispatchEvent(new Event("barkoul:app-ready")); }, []);
  const db = getSupabase();
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [user, setUser] = useState<{id:string} | null>(null);
  const [profileRole, setProfileRole] = useState<ProfileRole | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [roleRequest, setRoleRequest] = useState<{id:number;requested_role:"driver"|"owner";status:"pending"|"approved"|"rejected"} | null>(null);
  const [roleRequestMessage, setRoleRequestMessage] = useState("");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login"|"signup">("login");
  const [selectedAccountType, setSelectedAccountType] = useState<"driver"|"customer"|null>(null);
  const [authMessage, setAuthMessage] = useState("");
  const [authCooldownUntil, setAuthCooldownUntil] = useState(0);
  const [authCountdown, setAuthCountdown] = useState(0);
  useEffect(() => {
    if (!authCooldownUntil) { setAuthCountdown(0); return; }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((authCooldownUntil - Date.now()) / 1000));
      setAuthCountdown(remaining);
      if (remaining === 0) setAuthCooldownUntil(0);
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [authCooldownUntil]);
  const [passkeyMessage, setPasskeyMessage] = useState("");
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState<"checking" | "registered" | "none" | "error">("checking");
  const [resetMode, setResetMode] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [draft, setDraft] = useState<CargoDraft>(initialDraft);
  const [cargoSpace, setCargoSpace] = useState<"نصف الشاحنة"|"شاحنة كاملة"|"حمولة جزئية أخرى">("شاحنة كاملة");
  const [publishMessage, setPublishMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [truck, setTruck] = useState("");
  const [selectedVehicleCategory, setSelectedVehicleCategory] = useState<string | null>(null);
  const [adminRoute, setAdminRoute] = useState(() => window.location.hash === "#admin");
  const publishRoute = new URLSearchParams(window.location.search).get("page") === "publish";
  const servicesRoute = new URLSearchParams(window.location.search).get("page") === "services";

  useEffect(() => {
    const syncRoute = () => setAdminRoute(window.location.hash === "#admin");
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  async function refresh() {
    setLoading(true); setError("");
    try { setCargos(await listOpenCargos()); }
    catch { setError("تعذر تحميل الشحنات حالياً. تحقق من الاتصال ثم حاول مجدداً."); }
    finally { setLoading(false); }
  }

  async function refreshProfileRole() {
    if (!db || !user) return;
    setProfileLoading(true);
    setProfileError("");
    try {
      setProfileRole(await getCurrentProfileRole(user.id));
    } catch {
      setProfileRole(null);
      setProfileError("تعذر التحقق من صلاحيات الحساب. حدّث الصفحة وحاول مجدداً.");
    } finally {
      setProfileLoading(false);
    }
  }

  useEffect(() => {
    if (!db) { setLoading(false); return; }
    let alive = true;
    db.auth.getSession().then(({data, error: sessionError}) => {
      if (!alive) return;
      if (sessionError) {
        setAuthMessage("تعذر التحقق من جلسة الدخول. حاول تحديث الصفحة.");
        return;
      }
      setUser(data.session?.user ? {id:data.session.user.id} : null);
      // Read the query marker as well as Supabase's recovery hash. Supabase may
      // append access_token/type parameters to the hash, so hash === "#recovery"
      // alone is not reliable.
      if (hasRecoveryMarker()) {
        setAuthMode("login");
        if (data.session) {
          setRecoveryMode(true);
          setResetMode(false);
          setAuthMessage("أنشئ كلمة مرور جديدة لحسابك.");
        } else {
          // A URL marker alone is not proof of a valid recovery session.
          // Expired/consumed links must return to the reset-request form.
          setRecoveryMode(false);
          setResetMode(true);
          clearRecoveryMarker();
          setAuthMessage("رابط الاستعادة غير صالح أو استُخدم سابقاً. اطلب رابطاً جديداً ثم افتحه مرة واحدة.");
        }
      }
    }).catch(() => {
      if (alive) setAuthMessage("تعذر الاتصال بخدمة تسجيل الدخول. تحقق من الاتصال ثم أعد المحاولة.");
    });
    const {data:{subscription}} = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
        setResetMode(false);
        setAuthMode("login");
        setAuthMessage("أنشئ كلمة مرور جديدة لحسابك.");
      }
      // Clear any previous account's role before rendering the next auth state.
      setProfileRole(null);
      setProfileError("");
      setProfileLoading(Boolean(session?.user));
      setUser(session?.user ? {id:session.user.id} : null);
    });
    refresh();
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    if (!db || !user) {
      setProfileRole(null);
      setProfileLoading(false);
      setProfileError("");
      return () => { active = false; };
    }

    setProfileLoading(true);
    setProfileError("");
    getCurrentProfileRole(user.id)
      .then((role) => { if (active) setProfileRole(role); })
      .catch(() => {
        if (active) {
          setProfileRole(null);
          setProfileError("تعذر التحقق من صلاحيات الحساب. حدّث الصفحة وحاول مجدداً.");
        }
      })
      .finally(() => { if (active) setProfileLoading(false); });

    return () => { active = false; };
  }, [db, user?.id]);

  useEffect(() => {
    let active = true;
    if (!db || !user) { setRoleRequest(null); return () => { active = false; }; }
    db.from("profile_role_requests")
      .select("id,requested_role,status")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(
        ({ data }) => { if (active) setRoleRequest(data as typeof roleRequest); },
        () => { if (active) setRoleRequest(null); }
      );
    return () => { active = false; };
  }, [db, user?.id]);


  async function submitRoleRequest(requestedRole:"driver"|"owner") {
    if (!db || !user || profileRole !== "user") return;
    setBusy(true); setRoleRequestMessage("");
    try {
      const { error } = await db.from("profile_role_requests").insert({
        user_id:user.id, requested_role:requestedRole, status:"pending"
      });
      if (error) throw error;
      const { data } = await db.from("profile_role_requests")
        .select("id,requested_role,status").eq("user_id",user.id)
        .order("created_at",{ascending:false}).limit(1).maybeSingle();
      setRoleRequest(data as typeof roleRequest);
      setRoleRequestMessage("تم إرسال طلبك إلى الإدارة للمراجعة.");
    } catch {
      setRoleRequestMessage("يوجد طلب قيد المراجعة أو تعذر إرسال الطلب. حدّث الصفحة للتحقق من حالته.");
    } finally { setBusy(false); }
  }

  const [selectedGoods, setSelectedGoods] = useState("");
  const visible = useMemo(
    () => filterCargos(cargos, origin, destination, truck)
      .filter(c => !selectedGoods || matchesGoodsCategory(c.goods_type, selectedGoods)),
    [cargos, origin, destination, truck, selectedGoods]
  );

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    if (!db) return;
    const cooldownMs = getAuthCooldownRemaining(email);
    if (cooldownMs > 0) {
      setAuthCooldownUntil(Date.now() + cooldownMs);
      setAuthMessage("تم إيقاف المحاولة مؤقتاً لحماية الحساب. انتظر انتهاء المهلة قبل إعادة المحاولة؛ لا حاجة لتكرار الضغط.");
      return;
    }
    setBusy(true);
    setAuthMessage("");
    try {
      if (authMode === "signup") {
        if (!meetsBarkoulPasswordPolicy(password)) {
          setAuthMessage("كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.");
          return;
        }
        // Do not make account creation depend on an external password-check service.
        // Require only eight characters; Supabase remains responsible
        // for accepting or rejecting the credentials.
      }
      const result = authMode === "login"
        ? await db.auth.signInWithPassword({ email: email.trim(), password })
        : await db.auth.signUp({ email: email.trim(), password, options: { data: { full_name: fullName.trim(), requested_account_type: selectedAccountType ?? "customer" } } });
      if (result.error) throw result.error;
      clearAuthCooldown(email);
      setAuthCooldownUntil(0);
      setPassword("");
      const authenticatedUser = result.data.session?.user;
      if (authenticatedUser) {
        setUser({ id: authenticatedUser.id });
        let role: ProfileRole | null = null;
        try {
          role = await getCurrentProfileRole(authenticatedUser.id);
          setProfileRole(role);
        } catch {
          // A confirmed session is sufficient to enter the public services area.
        }
        window.location.assign(role === "admin" ? "./#admin" : role === "owner" ? "?page=publish#publish" : "?page=services");
        return;
      }
      setAuthMessage("تم إنشاء الحساب بنجاح، لكن لم يبدأ الدخول بعد. افتح رسالة تأكيد البريد الإلكتروني لإكمال التسجيل. إذا لم تجدها، تحقق من الرسائل غير المرغوب فيها.");
    } catch (error) {
      if (isAuthRateLimitError(error)) {
        const until = startAuthCooldown(email);
        setAuthCooldownUntil(until);
        setAuthMessage("وصلت خدمة الحسابات إلى حد المحاولات المؤقت. أوقفنا إعادة المحاولة لمدة 15 دقيقة؛ وقد يستمر تقييد مزود البريد مدة أطول.");
      } else {
        setAuthMessage(authErrorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  const refreshPasskeyStatus = useCallback(async () => {
    if (!db || !user) { setPasskeyStatus("none"); return; }
    setPasskeyStatus("checking");
    try {
      const { data, error } = await db.auth.passkey.list();
      if (error) throw error;
      setPasskeyStatus(Array.isArray(data) && data.length > 0 ? "registered" : "none");
    } catch {
      setPasskeyStatus("error");
    }
  }, [db, user?.id]);

  useEffect(() => {
    if (!user) { setPasskeyStatus("checking"); return; }
    void refreshPasskeyStatus();
  }, [user?.id, refreshPasskeyStatus]);

  async function signInWithPasskey() {
    if (!isPasskeyOriginConfigured()) { setPasskeyMessage(passkeyOriginNotice()); return; }
    if (!db) { setPasskeyMessage("هذه معاينة للواجهة فقط. لم تُربط بعد بخدمة حسابات اختبارية؛ لذلك لا يعمل الدخول بالبصمة أو بكلمة المرور هنا. لم يتم الاتصال بقاعدة بيانات الإنتاج حفاظاً على بياناتك. سيتم تفعيل تسجيل الدخول بعد تجهيز مشروع اختبار منفصل وآمن."); return; }
    if (!window.isSecureContext || !("credentials" in navigator) || !("PublicKeyCredential" in window)) {
      setPasskeyMessage("هذا المتصفح لا يدعم مفاتيح المرور هنا. افتح الموقع عبر HTTPS في متصفح حديث.");
      return;
    }
    setPasskeyBusy(true); setPasskeyMessage("");
    try {
      const { error } = await db.auth.signInWithPasskey();
      if (error) throw error;
      // Confirm the persisted session, then resolve the account role before routing.
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      const authenticatedUser = sessionData.session?.user;
      if (!authenticatedUser) throw new Error("Passkey sign-in returned without an authenticated session.");
      setUser({ id: authenticatedUser.id });
      let role: ProfileRole | null = null;
      try {
        role = await getCurrentProfileRole(authenticatedUser.id);
        setProfileRole(role);
      } catch {
        // The services page is safe for authenticated users even if role lookup is temporarily unavailable.
        setPasskeyMessage("تم التحقق من الدخول. تعذر تحميل صلاحيات الحساب؛ جارٍ فتح الخدمات.");
      }
      // Passkey sign-in always lands on the services hub. Publishing remains
      // available there through the existing role-aware publish entry point.
      window.location.assign(adminRoute ? "./#admin" : "?page=services");
    } catch (error) {
      setPasskeyMessage(passkeyErrorMessage(error));
    } finally { setPasskeyBusy(false); }
  }

  async function registerPasskey() {
    if (!isPasskeyOriginConfigured()) { setPasskeyMessage(passkeyOriginNotice()); return; }
    if (!db || !user) { setPasskeyMessage("سجّل الدخول أولاً قبل إضافة مفتاح المرور."); return; }
    if (passkeyStatus === "registered") { setPasskeyMessage("مفتاح المرور مسجّل بالفعل لهذا الحساب. يمكنك استخدام زر الدخول بالبصمة."); return; }
    if (!window.isSecureContext || !("credentials" in navigator) || !("PublicKeyCredential" in window)) {
      setPasskeyMessage("هذا المتصفح لا يدعم مفاتيح المرور هنا. افتح الموقع عبر HTTPS في متصفح حديث.");
      return;
    }
    setPasskeyBusy(true); setPasskeyMessage("");
    try {
      const { data, error } = await db.auth.registerPasskey();
      if (error) throw error;
      setPasskeyStatus("registered");
      setPasskeyMessage(data?.id ? "تم تسجيل مفتاح المرور على هذا الجهاز بنجاح." : "اكتملت عملية تسجيل مفتاح المرور.");
    } catch (error) {
      setPasskeyMessage(passkeyErrorMessage(error));
    } finally { setPasskeyBusy(false); }
  }

  async function completePasswordReset() {
    if (!db) return;
    if (!recoveryMode) {
      setResetMode(true);
      setAuthMessage("جلسة الاستعادة غير صالحة. اطلب رابطاً جديداً وافتحه مرة واحدة.");
      return;
    }
    if (!meetsBarkoulPasswordPolicy(password)) {
      setAuthMessage("كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirmPassword) {
      setAuthMessage("كلمتا المرور غير متطابقتين.");
      return;
    }
    setBusy(true); setAuthMessage("");
    try {
      // Do not gate password recovery on a third-party breach-check API.
      // Supabase Auth validates and securely stores the new password below.
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      const { error: signOutError } = await db.auth.signOut();
      if (signOutError) throw signOutError;
      setPassword("");
      setConfirmPassword("");
      setRecoveryMode(false);
      setResetMode(false);
      clearRecoveryMarker();
      setAuthMessage("تم تغيير كلمة المرور بنجاح. سجّل الدخول الآن بكلمة المرور الجديدة.");
    } catch (error) {
      setAuthMessage(authErrorMessage(error));
    } finally { setBusy(false); }
  }

  async function sendPasswordReset() {
    if (!db || !email.trim()) { setAuthMessage("أدخل بريدك الإلكتروني أولاً."); return; }
    const cooldownMs = getAuthCooldownRemaining(email);
    if (cooldownMs > 0) {
      setAuthCooldownUntil(Date.now() + cooldownMs);
      setAuthMessage("تم إيقاف إرسال رسائل الاستعادة مؤقتاً لحماية الحساب. انتظر انتهاء المهلة قبل طلب رسالة جديدة.");
      return;
    }
    setBusy(true); setAuthMessage("");
    try {
      // Keep the recovery marker in the query string; Supabase owns the URL hash
      // for access tokens and may replace a custom hash fragment during callback.
      // Always return to the public login screen so the recovery form is
      // visible regardless of whether the request started from another route.
      const recoveryUrl = new URL(window.location.pathname, window.location.origin);
      recoveryUrl.searchParams.set("auth", "recovery");
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: recoveryUrl.toString() });
      if (error) throw error;
      clearAuthCooldown(email);
      setAuthCooldownUntil(0);
      setAuthMessage("إذا كان البريد مسجلاً، فستصلك رسالة لإعادة تعيين كلمة المرور.");
    } catch (error) {
      if (isAuthRateLimitError(error)) {
        const until = startAuthCooldown(email);
        setAuthCooldownUntil(until);
        setAuthMessage("تجاوزت طلبات الاستعادة الحد الذي تسمح به خدمة البريد حالياً. لن يُرسل رابط جديد الآن؛ لا تكرر المحاولة. إذا وصلتك رسالة استعادة سابقة، استخدم أحدث رسالة فقط. قد يستمر التقييد أكثر من 15 دقيقة.");
      } else {
        setAuthMessage(authErrorMessage(error));
      }
    } finally { setBusy(false); }
  }

  async function submitCargo(event: FormEvent) {
    event.preventDefault(); setPublishMessage("");
    if (!user) { setPublishMessage("سجّل الدخول أولاً."); return; }
    if (!canPublishCargo(profileRole)) {
      setPublishMessage("هذا الحساب غير مفعّل لنشر الشحنات. يلزم تفعيل دور صاحب البضاعة من الإدارة.");
      return;
    }
    const normalizedDraft = normalizeCargoDraft({
      ...draft,
      offered_price_mad: null,
      notes: [`المساحة المطلوبة: ${cargoSpace}`, draft.notes?.trim()].filter(Boolean).join("\n")
    });
    const errors = validateCargoDraft(normalizedDraft, todayLocal());
    if (errors.length) { setPublishMessage(errors.join(" ")); return; }
    setBusy(true);
    try {
      await publishCargo(normalizedDraft);
      setDraft(initialDraft); setPublishMessage("تم إرسال الشحنة. سنحدّث القائمة.");
      await refresh();
    } catch { setPublishMessage("تعذر نشر الشحنة حالياً. تحقق من الاتصال والصلاحيات ثم حاول مجدداً."); }
    finally { setBusy(false); }
  }

  if (adminRoute) {
    return <AdminRoom
      user={user}
      profileRole={profileRole}
      profileLoading={profileLoading}
      profileError={profileError}
      onRefreshRole={() => void refreshProfileRole()}
      onSignOut={async () => { const { error } = db ? await db.auth.signOut() : { error: null }; if (error) { setAuthMessage("تعذر تسجيل الخروج. تحقق من الاتصال ثم حاول مجدداً."); return; } window.location.assign("./"); }}
      onSignInWithPasskey={() => void signInWithPasskey()}
      passkeyBusy={passkeyBusy}
      passkeyMessage={passkeyMessage}
    />;
  }

  if (publishRoute) {
    return <div className="app-shell">
      <header className="topbar home-topbar publish-topbar">
        <a className="brand home-brand" href="./" aria-label="Barkoul.ma الصفحة الرئيسية"><BrandTruck/><span className="brand-word">Barkoul<span>.ma</span></span></a>
        <nav aria-label="التنقل">
          <a className="home-nav-link" href="./">الصفحة الرئيسية</a>
          <a className="account-entry" href={user ? "#publish" : "#publish-account"}>{user ? "حسابي" : "دخول الحساب"}</a>
        </nav>
      </header>
      <main className="publish-page">
        <div className="publish-page-heading">
          <p className="eyebrow">Barkoul.ma · نشر الشحنات</p>
          <h1>أنشر شحنتك</h1>
          <p>أدخل تفاصيل الشحنة ليتعرف عليها السائقون ويقدموا لك عروض النقل المناسبة.</p>
        </div>
        {(!user || recoveryMode) ? (
          <section className="section split publish-account" id="publish-account">
            <div><p className="eyebrow">خطوة واحدة قبل النشر</p><h2>{recoveryMode ? "تعيين كلمة مرور جديدة" : resetMode ? "استعادة كلمة المرور" : authMode === "login" ? "مرحباً بعودتك" : "أنشئ حسابك"}</h2><p className="muted">سجّل الدخول أو أنشئ حساباً جديداً، ثم ستظهر لك استمارة نشر الشحنة هنا مباشرة.</p></div>
            <form className="form-card" onSubmit={recoveryMode ? (e)=>{e.preventDefault();void completePasswordReset();} : resetMode ? (e)=>{e.preventDefault();void sendPasswordReset();} : submitAuth}>
              {!resetMode && authMode === "signup" && <label>الاسم الكامل<input required maxLength={100} value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name"/></label>}
              {!recoveryMode && <label>البريد الإلكتروني<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label>}
              {recoveryMode ? <><label>كلمة المرور الجديدة<input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/></label><label>تأكيد كلمة المرور الجديدة<input type="password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} autoComplete="new-password"/></label></> : !resetMode && <label>كلمة المرور<input type="password" minLength={authMode === "signup" ? 8 : 6} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete={authMode==="login"?"current-password":"new-password"}/></label>}
              <button className="button button-primary" disabled={busy || !db || getAuthCooldownRemaining(email) > 0}>{busy?"جارٍ التنفيذ…":getAuthCooldownRemaining(email) > 0?"انتظر انتهاء المهلة":recoveryMode?"حفظ كلمة المرور الجديدة":resetMode?"إرسال رابط الاستعادة":authMode==="login"?"تسجيل الدخول":"إنشاء حساب"}</button>
              {!recoveryMode && !resetMode && authMode === "login" && isPasskeyOriginConfigured() && <button type="button" className="button button-outline" disabled={passkeyBusy || !db} onClick={()=>void signInWithPasskey()}>{passkeyBusy?"جارٍ التحقق…":"الدخول بالبصمة أو مفتاح المرور"}</button>}
              {!recoveryMode && !resetMode && authMode === "login" && !isPasskeyOriginConfigured() && <p className="form-message" role="status">{passkeyOriginNotice()}</p>}
              {!resetMode && !recoveryMode && authMode === "login" && passkeyMessage && <p className="form-message" role="status">{passkeyMessage}</p>}
              {!recoveryMode && !resetMode && authMode==="login" && <button type="button" className="text-button" onClick={()=>{setResetMode(true);setAuthMessage("");setPasskeyMessage("");}}>نسيت كلمة المرور؟</button>}
              <button type="button" className="text-button" onClick={()=>{if(recoveryMode || resetMode){setRecoveryMode(false);setResetMode(false);setPassword("");setConfirmPassword("");setAuthMode("login");if(recoveryMode) clearRecoveryMarker();}else{setAuthMode(authMode==="login"?"signup":"login");}setAuthMessage("");setPasskeyMessage("");}}>{recoveryMode?"العودة إلى تسجيل الدخول":resetMode?"العودة إلى الدخول":authMode==="login"?"ليس لديك حساب؟ أنشئ حساباً":"لديك حساب؟ سجل الدخول"}</button>
              {resetMode && authCountdown > 0 && <p className="form-message recovery-countdown" role="status" aria-live="polite"><span>الوقت المتبقي قبل إعادة المحاولة</span> <strong className="recovery-countdown-time">{String(Math.floor(authCountdown / 60)).padStart(2, "0")}:{String(authCountdown % 60).padStart(2, "0")}</strong><span>دقيقة:ثانية — لا تحتاج إلى الضغط مجدداً الآن.</span></p>}
                {authMessage && <p className="form-message" role="status">{authMessage}</p>}
            </form>
          </section>
        ) : (
          <section className="section publish-form-section" id="publish">
            <div className="section-heading"><div><p className="eyebrow">أضف فرصة نقل</p><h2>تفاصيل الشحنة</h2></div></div>
            {profileRole === "user" && <div className="form-card publish-role-card">
              <h3>تفعيل نوع حسابك</h3>
              <p className="muted">اختر دورك لإرسال طلب إلى الإدارة. لا يمكنك نشر الشحنات قبل اعتماد طلب صاحب البضائع.</p>
              {roleRequest?.status === "pending" ? <p className="form-message" role="status">طلب {roleRequest.requested_role === "owner" ? "صاحب بضائع" : "سائق"} قيد المراجعة.</p> :
               roleRequest?.status === "approved" ? <p className="form-message" role="status">تم اعتماد طلبك. حدّث الصفحة لتحديث الصلاحيات.</p> :
               <div className="hero-actions">
                 <button type="button" className="button button-primary" disabled={busy} onClick={()=>void submitRoleRequest("owner")}>أنا صاحب بضائع</button>
                 <button type="button" className="button button-light" disabled={busy} onClick={()=>void submitRoleRequest("driver")}>أنا سائق</button>
               </div>}
              {roleRequestMessage && <p className="form-message" role="status">{roleRequestMessage}</p>}
            </div>}
            <form className="form-card cargo-form" onSubmit={submitCargo}>
              <label>عنوان الشحنة<input required maxLength={120} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
              <div className="form-grid">
                <label>مدينة الانطلاق<input required maxLength={100} value={draft.origin_city} onChange={e=>setDraft({...draft,origin_city:e.target.value})}/></label>
                <label>مدينة الوصول<input required maxLength={100} value={draft.destination_city} onChange={e=>setDraft({...draft,destination_city:e.target.value})}/></label>
                <label>نوع البضاعة<input required value={draft.goods_type} onChange={e=>setDraft({...draft,goods_type:e.target.value})} placeholder="خضر، فواكه، مواد بناء…"/></label>
                <label>وزن الحمولة التقريبي (كغ أو طن)<input inputMode="decimal" placeholder="مثلاً 1500 كغ أو 1.5 طن" value={draft.weight_text ?? ""} onChange={e=>setDraft({...draft,weight_text:e.target.value || null})}/><small className="muted">اكتب الوزن والوحدة بوضوح.</small></label>
                <fieldset className="cargo-space-field"><legend>كم مساحة تحتاج من الشاحنة؟</legend><div className="cargo-space-options"><label><input type="radio" name="cargo-space" checked={cargoSpace==="نصف الشاحنة"} onChange={()=>setCargoSpace("نصف الشاحنة")}/> نصف الشاحنة</label><label><input type="radio" name="cargo-space" checked={cargoSpace==="شاحنة كاملة"} onChange={()=>setCargoSpace("شاحنة كاملة")}/> شاحنة كاملة</label><label><input type="radio" name="cargo-space" checked={cargoSpace==="حمولة جزئية أخرى"} onChange={()=>setCargoSpace("حمولة جزئية أخرى")}/> حمولة جزئية أخرى</label></div></fieldset>
                <label>نوع المركبة<select required value={draft.truck_type} onChange={e=>setDraft({...draft,truck_type:e.target.value})}><option value="">اختر النوع</option>{TRUCK_TYPES.map(t=><option key={t}>{t}</option>)}<optgroup label="الحافلات">{BUS_TYPES.map(t=><option key={t}>{t}</option>)}</optgroup></select></label>
                <label>تاريخ النقل<input type="date" required min={todayLocal()} value={draft.loading_date} onChange={e=>setDraft({...draft,loading_date:e.target.value})}/></label>
                
              </div>
              <label>ملاحظات<textarea maxLength={1000} value={draft.notes ?? ""} onChange={e=>setDraft({...draft,notes:e.target.value || null})}/></label>
              <button className="button button-primary" disabled={busy || profileLoading || !canPublishCargo(profileRole)}>{busy?"جارٍ النشر…":"نشر الشحنة"}</button>
              {profileLoading && <p className="form-message" role="status">جارٍ التحقق من صلاحية الحساب…</p>}
              {profileError && <p className="form-message" role="status">{profileError}</p>}
              {!profileLoading && !profileError && !canPublishCargo(profileRole) && <p className="form-message" role="status">حسابك مسجل، لكن لم يُفعّل بعد كصاحب بضاعة. أرسل طلب تفعيل صاحب البضائع أعلاه وانتظر موافقة الإدارة.</p>}
              {!profileLoading && !canPublishCargo(profileRole) && <button type="button" className="text-button" onClick={() => void refreshProfileRole()}>إعادة التحقق من الصلاحية</button>}
              {publishMessage && <p className="form-message" role="status">{publishMessage}</p>}
            </form>
          </section>
        )}
      </main>
      <footer className="reference-footer"><strong>Barkoul.ma <span>—</span> معاً نحو نقل أسهل وأسرع</strong></footer>
    </div>;
  }

  if (!servicesRoute) {
    return <div className="app-shell entry-shell">
      <header className="topbar home-topbar entry-topbar approved-entry-topbar">
        <a className="brand home-brand" href="./" aria-label="Barkoul.ma الصفحة الرئيسية"><BrandTruck/><span className="brand-word">Barkoul<span>.ma</span></span></a>
        <strong className="entry-country">ربط أصحاب البضائع بسائقي الشاحنات</strong>
        <nav aria-label="روابط التواصل" className="entry-social-nav">
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText + " " + shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر واتساب">◉</a><a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر فيسبوك">f</a><a href="https://www.instagram.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToInstagram();}} aria-label="مشاركة عبر إنستغرام">◎</a><a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر لينكدإن">in</a><a href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر تيليغرام">✈</a><a href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر X">𝕏</a><a href="https://www.messenger.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.messenger.com/");}} aria-label="مشاركة عبر ماسنجر">➤</a><a href="https://www.tiktok.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.tiktok.com/");}} aria-label="مشاركة عبر تيك توك">♪</a><a href="https://www.snapchat.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.snapchat.com/");}} aria-label="مشاركة عبر سناب شات">👻</a><a href="https://www.youtube.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.youtube.com/");}} aria-label="مشاركة عبر يوتيوب">▶</a>
        </nav>
      </header>
      <main className="approved-entry-main">
        <section className="approved-entry-hero" aria-labelledby="entry-title">
          <div className="approved-entry-visual">
            <div className="approved-entry-map">
              <div className="approved-map-art">
                <MoroccoMark/>
              </div>
              <span>خريطة المغرب كاملة</span>
            </div>
            <div className="approved-entry-vehicles">
              <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Volvo_FH_%282024%29.jpg/960px-Volvo_FH_%282024%29.jpg" alt="شاحنات كبيرة فولفو للنقل الثقيل" fetchPriority="high" onError={(event)=>{event.currentTarget.onerror=null;event.currentTarget.style.display="none";}}/>
              <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg" alt="شاحنة صغيرة إيسوزو NPR-HD" fetchPriority="high"/>
              <img src="https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg" alt="حافلة Irizar Volvo لنقل الركاب" fetchPriority="high"/>
            </div>
            <div className="approved-entry-brand">
              <BrandTruck/><strong>Barkoul<span>.ma</span></strong>
              <b>ربط أصحاب البضائع بسائقي الشاحنات</b>
            </div>
          </div>
          <section className="approved-login-card" id="entry-account" aria-labelledby="entry-account-title">
            {user && !recoveryMode ? <div className="entry-signed-in">
              <p className="eyebrow">مرحباً بعودتك</p><h2 id="entry-account-title">أنت مسجل الدخول بالفعل</h2>
              {passkeyStatus === "checking" && <p className="form-message" role="status">جارٍ التحقق من مفاتيح المرور المسجّلة…</p>}
              {passkeyStatus === "registered" && <><p className="form-message" role="status">مفتاح المرور مسجّل لهذا الحساب. لاختبار البصمة، سجّل الخروج أولاً ثم اختر «الدخول بالبصمة أو مفتاح المرور».</p><button type="button" className="button button-outline" disabled={passkeyBusy || !db} onClick={async()=>{setPasskeyBusy(true);setPasskeyMessage("");try{const {error}=await db!.auth.signOut();if(error)throw error;setUser(null);setPasskeyStatus("none");setAuthMode("login");setPasskeyMessage("تم تسجيل الخروج. اختر الآن «الدخول بالبصمة أو مفتاح المرور» لإعادة الدخول.");}catch{setPasskeyMessage("تعذر تسجيل الخروج بأمان. حدّث الصفحة وحاول مجدداً.");}finally{setPasskeyBusy(false);}}}>{passkeyBusy?"جارٍ التنفيذ…":"تسجيل الخروج ثم اختبار الدخول بالبصمة"}</button></>}
              {isPasskeyOriginConfigured() && passkeyStatus === "none" && <button type="button" className="button button-outline" disabled={passkeyBusy || !db} onClick={()=>void registerPasskey()}>{passkeyBusy?"جارٍ التسجيل…":"تفعيل الدخول بالبصمة على هذا الجهاز"}</button>}
              {isPasskeyOriginConfigured() && passkeyStatus === "error" && <div><p className="form-message" role="status">تعذر التحقق من المفاتيح المسجّلة. لم نحذف أو نغيّر أي مفتاح.</p><button type="button" className="button button-outline" onClick={()=>void refreshPasskeyStatus()}>إعادة التحقق</button></div>}
              {authMode === "login" && passkeyMessage && <p className="form-message" role="status">{passkeyMessage}</p>}
              <a className="button button-primary" href="?page=services">الدخول إلى الموقع</a>
            </div> : <>
              <div className="approved-login-heading"><span aria-hidden="true">♙</span><h1 id="entry-account-title">{recoveryMode ? "تعيين كلمة مرور جديدة" : resetMode ? "استعادة كلمة المرور" : authMode === "login" ? "تسجيل الدخول" : "إنشاء حساب جديد"}</h1></div>
              {!recoveryMode && !resetMode && <div className="account-type-picker" role="group" aria-label="نوع الحساب">
                <h2>قبل المتابعة، اختر نوع حسابك</h2>
                <div className="account-type-options">
                  <button type="button" className={selectedAccountType==="driver"?"account-type-option selected":"account-type-option"} aria-pressed={selectedAccountType==="driver"} onClick={()=>{setSelectedAccountType("driver");setAuthMode("signup");setAuthMessage("");}}><span aria-hidden="true">🚚</span><strong>أنا سائق</strong><small>أستقبل طلبات نقل الشحنات</small></button>
                  <button type="button" className={selectedAccountType==="customer"?"account-type-option selected":"account-type-option"} aria-pressed={selectedAccountType==="customer"} onClick={()=>{setSelectedAccountType("customer");setAuthMode("signup");setAuthMessage("");}}><span aria-hidden="true">👤</span><strong>أنا زبون</strong><small>أطلب خدمة النقل وأتابع طلبي</small></button>
                  
                </div>
                {!selectedAccountType && <p className="account-type-hint">اختر نوع الحساب للمتابعة.</p>}
              </div>}
              <form className="approved-login-form" onSubmit={recoveryMode ? (e)=>{e.preventDefault();void completePasswordReset();} : resetMode ? (e)=>{e.preventDefault();void sendPasswordReset();} : submitAuth}>
                {!resetMode && authMode === "signup" && <label>الاسم الكامل<input required maxLength={100} value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name"/></label>}
                {!recoveryMode && <label>البريد الإلكتروني<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="البريد الإلكتروني"/></label>}
                {recoveryMode ? <><label>كلمة المرور الجديدة<input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" placeholder="كلمة المرور الجديدة"/></label><label>تأكيد كلمة المرور الجديدة<input type="password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} autoComplete="new-password" placeholder="أعد كتابة كلمة المرور"/></label></> : !resetMode && <label>كلمة المرور<input type="password" minLength={authMode==="signup"?8:6} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete={authMode==="login"?"current-password":"new-password"} placeholder="كلمة المرور"/></label>}
                <button className="button button-primary approved-login-submit" disabled={busy || !db || (!recoveryMode && !resetMode && !selectedAccountType) || (resetMode && getAuthCooldownRemaining(email) > 0)}>{busy?"جارٍ التنفيذ…":recoveryMode?"حفظ كلمة المرور الجديدة":resetMode && getAuthCooldownRemaining(email) > 0?"الإرسال متوقف مؤقتاً":resetMode?"إرسال رابط الاستعادة":authMode==="login"?"دخول":"إنشاء حساب"}</button>
                {!recoveryMode && !resetMode && authMode === "login" && <button type="button" className="button button-outline" disabled={passkeyBusy || !db} onClick={()=>void signInWithPasskey()}>{passkeyBusy?"جارٍ التحقق…":"الدخول بالبصمة أو مفتاح المرور"}</button>}
                {passkeyMessage && <p className="form-message" role="status">{passkeyMessage}</p>}
                {!recoveryMode && !resetMode && authMode==="login" && <button type="button" className="approved-reset-button" onClick={()=>{setResetMode(true);setAuthMessage("");}}>نسيت كلمة المرور؟</button>}
                <button type="button" className="text-button" onClick={()=>{if(recoveryMode || resetMode){if(recoveryMode) clearRecoveryMarker();setRecoveryMode(false);setResetMode(false);setPassword("");setConfirmPassword("");setAuthMode("login");}else{setAuthMode(authMode==="login"?"signup":"login");}setAuthMessage("");}}>{recoveryMode?"العودة إلى تسجيل الدخول":resetMode?"العودة إلى الدخول":authMode==="login"?"ليس لديك حساب؟ أنشئ حساباً":"لديك حساب؟ سجل الدخول"}</button>
                {resetMode && authCountdown > 0 && <p className="form-message" role="status" aria-live="polite">يمكنك إعادة المحاولة بعد <strong>{String(Math.floor(authCountdown / 60)).padStart(2, "0")}:{String(authCountdown % 60).padStart(2, "0")}</strong> دقيقة:ثانية.</p>}
                {authMessage && <p className="form-message" role="status">{authMessage}</p>}
              </form>
              <div className="approved-login-social"><span>أو تابعنا على وسائل التواصل الاجتماعي</span><div className="social-links"><a href={`https://wa.me/?text=${encodeURIComponent(shareText + " " + shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر واتساب">◉</a><a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر فيسبوك">f</a><a href="https://www.instagram.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToInstagram();}} aria-label="مشاركة عبر إنستغرام">◎</a><a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر لينكدإن">in</a><a href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر تيليغرام">✈</a><a href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر X">𝕏</a><a href="https://www.messenger.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.messenger.com/");}} aria-label="مشاركة عبر ماسنجر">➤</a><a href="https://www.tiktok.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.tiktok.com/");}} aria-label="مشاركة عبر تيك توك">♪</a><a href="https://www.snapchat.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.snapchat.com/");}} aria-label="مشاركة عبر سناب شات">👻</a><a href="https://www.youtube.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.youtube.com/");}} aria-label="مشاركة عبر يوتيوب">▶</a></div></div>
            </>}
          </section>
        </section>
        <a className="approved-guest-entry" href="?page=services">تصفح خدمات الموقع كزائر <span>←</span></a>
      </main>
      <footer className="approved-entry-footer"><span>♧ دعم فني ومساعدة</span><span>✓ أمان وموثوقية</span><span>♧ سهولة في الاستخدام</span><span>▣ نقل سريع ومضمون</span><strong>Barkoul.ma — نقل آمن، تجارتك في أمان</strong><details className="approved-map-attribution"><summary>مصادر الصور وحقوق الاستخدام</summary><span>مصدر خريطة المغرب: <a href="https://commons.wikimedia.org/wiki/File:Morocco_full_map.svg" target="_blank" rel="noreferrer">Vegeta228</a> · <a href="https://commons.wikimedia.org/wiki/File:Moscow,_Hyundai_PorterII,_July_2025_02.jpg" target="_blank" rel="noreferrer">Hyundai Porter II (2025)</a> · <a href="https://commons.wikimedia.org/wiki/File:2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White,_front_left,_2026-05-09.jpg" target="_blank" rel="noreferrer">Isuzu NPR-HD 2024 — Wikimedia Commons</a> · <a href="https://commons.wikimedia.org/wiki/File:Irizar_i6.jpg" target="_blank" rel="noreferrer">Irizar i6 con chasis Volvo — Jaime Collado Roldán (CC BY-SA 3.0)</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></span></details></footer>
    </div>;
  }

  const cargoCategories = [
    ["الخضر والفواكه","photo-1540420773420-3366772f4999"],["الحبوب والدقيق","photo-1574323347407-f5e1ad6d020b"],["الألبان ومشتقاتها","photo-1563636619-e9143da7973b"],["المواد المجمدة","photo-1518843875459-f738682238a6"],
    ["الإسمنت","photo-1518709268805-4e9042af9f23"],["الآجر والطوب","photo-1581094794329-c8112a89af12"],["الحديد والمعادن","photo-1504917595217-d4dc5ebe6122"],["الرمل والحصى","photo-1518709268805-4e9042af9f23"],["السيراميك","photo-1600607687939-ce8a6c25118c"],["الخشب","photo-1530124566582-a618bc2615dc"],
    ["الأثاث","photo-1555041469-a586c61ea9bc"],["الأجهزة المنزلية","photo-1555041469-a586c61ea9bc"],["التجهيز والديكور","photo-1600210492486-724fe5c67fb0"],
    ["السلع المعلبة","photo-1607082349566-187342175e2f"],["الآلات الصناعية","photo-1581092335878-2d9ff86ca2bf"],["الأقمشة والملابس","photo- textile"],["البلاستيك","photo-1607082349566-187342175e2f"],["الورق والكرتون","photo-1607082349566-187342175e2f"],["الإلكترونيات","photo-1498049794561-7780e7231661"],
    ["السيارات","photo-1492144534655-ae79c964c9d7"],["معدات الحفر","photo- excavator"],["المعدات الفلاحية","photo- tractor"],["الأنابيب والمعادن","photo-1504917595217-d4dc5ebe6122"],["المولدات","photo-1518709268805-4e9042af9f23"],["الحمولات الضخمة","photo-1601584115197-04ecc0da31d7"],
    ["بضائع متنوعة","photo-1607082349566-187342175e2f"],["شحنات خاصة","photo-1601584115197-04ecc0da31d7"]
  ];
  const categoryImages: Record<string,string> = {    "الخضر والفواكه":"https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=80",
    "الحبوب والدقيق":"https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=500&q=80",    "الألبان ومشتقاتها":"https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=500&q=80",
    "المواد المجمدة":categoryArtwork("frozen"),
    "الإسمنت":categoryArtwork("cement"),
    "الآجر والطوب":categoryArtwork("bricks"),
    "الحديد والمعادن":"https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=500&q=80",
    "الرمل والحصى":categoryArtwork("gravel"),
    "السيراميك":"https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=500&q=80",
    "الخشب":"https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=500&q=80",
    "الأثاث":"https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=500&q=80",
    "الأجهزة المنزلية":categoryArtwork("appliances"),
    "التجهيز والديكور":"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=500&q=80",
    "السلع المعلبة":categoryArtwork("cans"),
    "الآلات الصناعية":"https://images.unsplash.com/photo-1581092335878-2d9ff86ca2bf?auto=format&fit=crop&w=500&q=80",
    "الأقمشة والملابس":"https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=500&q=80",
    "البلاستيك":categoryArtwork("plastic"),
    "الورق والكرتون":categoryArtwork("paper"),
    "الإلكترونيات":"https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=500&q=80",
    "السيارات":"https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=500&q=80",
    "معدات الحفر":categoryArtwork("excavator"),
    "المعدات الفلاحية":categoryArtwork("tractor"),
    "الأنابيب والمعادن":categoryArtwork("pipes"),
    "المولدات":categoryArtwork("generator"),
    "الحمولات الضخمة":"https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=500&q=80",
    "بضائع متنوعة":categoryArtwork("boxes"),
    "شحنات خاصة":categoryArtwork("special")
  };
  return <div className="app-shell">
    <header className="topbar home-topbar services-topbar approved-services-topbar">
      <a className="brand home-brand" href="./" aria-label="Barkoul.ma الصفحة الرئيسية"><BrandTruck/><span className="brand-word">Barkoul<span>.ma</span></span></a>
      <nav aria-label="التنقل"><a className="home-nav-link" href="./">الرئيسية</a><a className="home-nav-link" href="#search">أبحث عن شحنة</a><a className="account-entry" href={user ? "?page=publish#publish" : "?page=publish#publish-account"}>أنشر شحنة</a><a className="home-nav-link" href="#categories">أنواع المركبات</a><a className="home-nav-link" href="#footer">الدعم والمساعدة</a><a className="account-entry" href="#admin">غرفة المدير</a></nav>
    </header>
    <main>
      <section className="approved-services-hero">
        <div className="approved-services-hero-copy"><p className="home-kicker">منصتكم للنقل والشحن في المغرب</p><h1>Barkoul.ma</h1><h2>ربط أصحاب البضائع بسائقي الشاحنات</h2><div className="hero-actions"><a className="button button-primary" href={user ? "?page=publish#publish" : "?page=publish#publish-account"}>أنشر شحنة</a><a className="button button-light" href="#search">أبحث عن شحنة</a></div></div>
        <div className="approved-services-hero-photo approved-hero-vehicle-showcase"><figure className="approved-hero-vehicle-card"><img src="https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Volvo_FH_%282024%29.jpg/960px-Volvo_FH_%282024%29.jpg" alt="شاحنة فولفو كبيرة للنقل الثقيل" fetchPriority="high" decoding="async" onError={event=>{event.currentTarget.onerror=null;event.currentTarget.src=categoryArtwork("smallTruck");}}/><figcaption>شاحنات كبيرة</figcaption></figure><figure className="approved-hero-vehicle-card"><img src="https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg/960px-2024_Isuzu_NPR-HD_Box_Truck_in_Mineral_White%2C_front_left%2C_2026-05-09.jpg" alt="شاحنة إيسوزو NPR-HD حديثة" fetchPriority="high" decoding="async" onError={event=>{event.currentTarget.onerror=null;event.currentTarget.src=categoryArtwork("smallTruck");}}/><figcaption>شاحنات صغيرة</figcaption></figure><figure className="approved-hero-vehicle-card"><img src="https://upload.wikimedia.org/wikipedia/commons/6/67/Irizar_i6.jpg" alt="حافلة Irizar i6 على هيكل Volvo" fetchPriority="high" decoding="async" onError={event=>{event.currentTarget.onerror=null;event.currentTarget.src=categoryArtwork("bus");}}/><figcaption>الحافلات</figcaption></figure></div>
      </section>
      <section className="approved-search-panel" id="search"><div className="approved-search-actions"><a className="button button-primary" href={user ? "?page=publish#publish" : "?page=publish#publish-account"}>أنشر شحنة</a><a className="button button-light" href="#available-cargos">أبحث عن شحنة</a></div><div className="filters"><label>من مدينة<input value={origin} onChange={e=>setOrigin(e.target.value)} placeholder="مثلاً الدار البيضاء"/></label><label>إلى مدينة<input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="مثلاً مراكش"/></label><label>نوع المركبة<select value={truck} onChange={e=>setTruck(e.target.value)}><option value="">جميع الأنواع</option>{TRUCK_TYPES.map(t=><option key={t}>{t}</option>)}<optgroup label="الحافلات">{BUS_TYPES.map(t=><option key={t}>{t}</option>)}</optgroup></select></label><button className="button button-primary" onClick={()=>document.getElementById("available-cargos")?.scrollIntoView({behavior:"smooth"})}>بحث الآن</button></div></section>
      <section className="approved-categories" id="categories" aria-label="جميع أنواع الشحنات"><div className="category-heading"><p className="eyebrow">كل أنواع النقل</p><h2>جميع أنواع الشحنات والبضائع</h2><p>اختر السلعة لعرض الشحنات المطابقة، أو استخدم «شحنات أخرى» إذا لم تجد نوع بضاعتك.</p></div><div className="approved-category-grid">{cargoCategories.map(([name])=><a key={name} href="#available-cargos" onClick={()=>setSelectedGoods(name)}><img src={categoryImages[name] || categoryImages["بضائع متنوعة"]} alt={name} loading="lazy" decoding="async" onError={(event)=>{event.currentTarget.onerror=null;event.currentTarget.src=categoryImages["بضائع متنوعة"];}}/><strong>{name}</strong></a>)}</div><div className="approved-other-note"><strong>شحنات أخرى</strong><span>لم تجد السلعة؟ يمكنك كتابة اسمها وإضافة صورتها عند نشر الشحنة.</span><a href={user ? "?page=publish#publish" : "?page=publish#publish-account"}>أضف شحنة أخرى</a></div></section>
      <section className="vehicle-category-section" id="vehicle-categories" aria-label="فئات المركبات">
        <div className="category-heading"><p className="eyebrow">اختر نوع المركبة</p><h2>الشاحنات والحافلات</h2><p>اختر فئة المركبة ثم النوع المطلوب لتصفية الشحنات.</p></div>
        <div className="vehicle-picker-layout">
          <nav className="vehicle-category-list" aria-label="فئات المركبات">
            {VEHICLE_GROUPS.map(group=><button type="button" className={selectedVehicleCategory===group.key?"vehicle-category-tab active":"vehicle-category-tab"} key={group.key} onClick={()=>setSelectedVehicleCategory(group.key)} aria-pressed={selectedVehicleCategory===group.key}><img src={group.image} alt={group.title} loading="lazy" decoding="async"/><span>{group.title}</span><small>{group.subtitle}</small></button>)}
          </nav>
          {selectedVehicleCategory ? (()=>{const group=VEHICLE_GROUPS.find(item=>item.key===selectedVehicleCategory)!;return <div className="vehicle-subtype-panel" aria-live="polite">
            <div className="vehicle-feature">
              <img src={group.image} alt={group.title} loading="lazy" decoding="async" onError={event=>{event.currentTarget.onerror=null;event.currentTarget.src=VEHICLE_GROUPS[0].image;}}/>
              <div><p className="eyebrow">اختيار حسب حاجتك</p><h3>{group.title}</h3><p>{group.subtitle}</p><strong>{group.types.length} أنواع متاحة</strong></div>
            </div>
            <div className="vehicle-subtype-heading"><div><h3>اختر النوع المناسب</h3><p>اضغط على الصورة أو الاسم لتحديد المركبة</p></div></div>
            <div className="vehicle-subtype-grid vehicle-icon-grid">{group.types.map(vehicle=><button type="button" className={truck===vehicle.name?"vehicle-subtype-card vehicle-icon-card selected":"vehicle-subtype-card vehicle-icon-card"} key={vehicle.name} onClick={()=>{setTruck(vehicle.name);document.getElementById("search")?.scrollIntoView({behavior:"smooth"});}}><span className="vehicle-type-picture"><img src={vehiclePhoto(vehicle.name)} alt={`صورة ${vehicle.name}`} title={vehicle.name} loading="lazy" decoding="async" onError={event=>{event.currentTarget.onerror=null;event.currentTarget.src=group.image;}}/></span><span><strong>{vehicle.name}</strong><small>{vehicle.detail}</small></span>{truck===vehicle.name&&<b className="vehicle-picked-mark">✓ تم الاختيار</b>}</button>)}</div>
          </div>})() : <div className="vehicle-empty-state"><span>🚚</span><h3>اختر فئة المركبة</h3><p>ستظهر هنا صورة المركبة وأنواعها لتختار ما يناسب بضاعتك.</p></div>}
        </div>
      </section>
      {!db && <div className="notice notice-warn">الاتصال بقاعدة البيانات غير مضبوط بعد. أضف متغيرات البيئة في إعدادات البناء قبل اختبار الحسابات والشحنات.</div>}
      <section className="section" id="available-cargos"><div className="section-heading"><div><p className="eyebrow">اكتشف الفرص</p><h2>الشحنات المتاحة</h2></div><button className="button button-outline" onClick={refresh} disabled={!db || loading}>تحديث</button></div>
        {selectedGoods && <p className="selected-category">التصنيف المختار: {selectedGoods} <button className="text-button" onClick={()=>setSelectedGoods("")}>إلغاء التصفية</button></p>}
        
        {loading ? <p className="muted">جاري تحميل الشحنات…</p> : error ? <p className="notice notice-warn">{error}</p> : visible.length === 0 ? <p className="empty">لا توجد شحنات مطابقة حالياً.</p> :
          <div className="cargo-grid">{visible.map(c=>{const space=c.notes?.split(String.fromCharCode(10)).find(note=>note.startsWith("المساحة المطلوبة:"))?.replace("المساحة المطلوبة:","").trim();const publicNotes=c.notes?.split(String.fromCharCode(10)).filter(note=>!note.startsWith("المساحة المطلوبة:")).join(" ").trim();return <article className="cargo-card" key={c.id}><img className="cargo-card-image" src={categoryImages[c.goods_type] || Object.entries(categoryImages).find(([category])=>Boolean(c.goods_type) && (c.goods_type.includes(category) || category.includes(c.goods_type)))?.[1] || categoryImages["بضائع متنوعة"]} alt={`صورة ${c.goods_type || "البضائع"}`} loading="lazy" decoding="async" onError={(event)=>{event.currentTarget.onerror=null;event.currentTarget.src=categoryImages["بضائع متنوعة"];}}/><div className="cargo-card-top"><span className="tag">{c.truck_type}</span><span className="muted">{c.loading_date}</span></div><h3>{c.title}</h3><p className="route">{c.origin_city}<span>←</span>{c.destination_city}</p><div className="cargo-facts"><span>{c.goods_type}</span>{c.weight_text&&<span>{c.weight_text}</span>}{space&&<span>{space}</span>}</div><details className="cargo-details"><summary>عرض التفاصيل</summary><div><p><b>نوع المركبة:</b> {c.truck_type}</p><p><b>تاريخ النقل:</b> {c.loading_date}</p>{publicNotes&&<p><b>ملاحظات:</b> {publicNotes}</p>}</div></details></article>})}</div>}
      </section>
      {user && (profileRole === "owner" || profileRole === "driver") && <Workspace key={user.id} userId={user.id} role={profileRole} openCargos={cargos}/>}
    </main>
    <footer className="reference-footer" id="footer"><div className="social-links" aria-label="روابط التواصل"><a href={`https://wa.me/?text=${encodeURIComponent(shareText + " " + shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر واتساب">◉</a><a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر فيسبوك">f</a><a href="https://www.instagram.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToInstagram();}} aria-label="مشاركة عبر إنستغرام">◎</a><a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر لينكدإن">in</a><a href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر تيليغرام">✈</a><a href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" aria-label="مشاركة عبر X">𝕏</a><a href="https://www.messenger.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.messenger.com/");}} aria-label="مشاركة عبر ماسنجر">➤</a><a href="https://www.tiktok.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.tiktok.com/");}} aria-label="مشاركة عبر تيك توك">♪</a><a href="https://www.snapchat.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.snapchat.com/");}} aria-label="مشاركة عبر سناب شات">👻</a><a href="https://www.youtube.com/" onClick={(event)=>{event.preventDefault();void shareBarkoulToPlatform("https://www.youtube.com/");}} aria-label="مشاركة عبر يوتيوب">▶</a></div><small className="vehicle-photo-credits">صور المركبات: <a href="https://commons.wikimedia.org/wiki/File:Volvo_FH_(2024).jpg" target="_blank" rel="noreferrer">Volvo Trucks / Lars Ardarve</a> · <a href="https://commons.wikimedia.org/wiki/File:Volvo_FH_Gas_Powered_2023.jpg" target="_blank" rel="noreferrer">Volvo Trucks DE</a> · <a href="https://commons.wikimedia.org/wiki/File:2023_Hino_S5_Day_Cab_Refrigerator_Box_Truck_in_White,_Front_Right,_07-13-2023.jpg" target="_blank" rel="noreferrer">Elise240SX</a> · <a href="https://commons.wikimedia.org/wiki/File:DAF_XB,_IAA_2024,_Hanover_(P1190880).jpg" target="_blank" rel="noreferrer">Matti Blume</a> · <a href="https://commons.wikimedia.org/wiki/File:FAW_Tiger_V_4x2_dump_truck.jpg" target="_blank" rel="noreferrer">Jamshid Nurkulov</a> · <a href="https://commons.wikimedia.org/wiki/File:Tanker-truck.jpeg" target="_blank" rel="noreferrer">Grandmaster Huon</a> · <a href="https://commons.wikimedia.org/wiki/File:Newer_Prevost_H3-45_coach_bus_at_Mercyhurst_University.jpg" target="_blank" rel="noreferrer">Baron Maddock</a> · <a href="https://commons.wikimedia.org/wiki/File:Hyundai_HD50s_GT_Class_2_Modern_Mini_Bus_2025.jpg" target="_blank" rel="noreferrer">Captainmorlypogi1959</a> · <a href="https://commons.wikimedia.org/wiki/File:Mercedes-Benz_Sprinter_City_65_minibus_of_EMT_Málaga_01.jpg" target="_blank" rel="noreferrer">Daniel Capilla</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> / <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> / CC0.</small><strong>Barkoul.ma — نقل آمن، تجارتك في أمان</strong><p className="footer-contact"><span>فريق Barkoul.ma</span> · البريد الرسمي: <a href="mailto:contact.barkoul@gmail.com">contact.barkoul@gmail.com</a></p></footer>
  </div>;

}