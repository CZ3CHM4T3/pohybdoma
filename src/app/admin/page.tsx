"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { GripVertical, Radio, UserX, Film, Flame, CalendarDays, CalendarCheck, Users, Star, Mail, Compass, BarChart3, Gift, FileText, Receipt, Trash2, Package, LayoutDashboard, ClipboardList, Send, CheckCheck, MailWarning, Eye, Sigma, Dumbbell } from "lucide-react";
import { BlogAdmin } from "@/components/admin/BlogAdmin";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isAdminEmail } from "@/lib/admin";
import { TIER_STYLES, normalizeTier, tierToDb } from "@/lib/tiers";
import QRCode from "qrcode";
import { MonthCalendar } from "@/components/admin/MonthCalendar";
import { WeekCalendar } from "@/components/admin/WeekCalendar";
import { INVOICE_SUPPLIER, INVOICE_SETTINGS, invoiceConfigured } from "@/lib/invoice-config";
import { spdString } from "@/lib/qr-payment";
import { BUSINESS } from "@/lib/invoice-business";
import { buildSpayd, qrUrl, fmtCzDate, fillIntro, monthLabelCs } from "@/lib/invoice";
import { InvoiceDocument, type InvoiceDocData } from "@/components/InvoiceDocument";
import { VIDEO_COLS, type VideoRow } from "@/lib/content";
import { DatePicker, MonthPicker, MonthMultiPicker } from "@/components/ui/DatePicker";
import {
  FILTER_BODY, FILTER_SYSTEMS, FILTER_PROPS, FILTER_GOALS, FILTER_SUITABILITY,
} from "@/lib/filters";
import { MOCK_VIDEOS } from "@/lib/mock-data";
import type { UserTier, AccessLevel } from "@/types";

const ACCESS_OPTS: AccessLevel[] = ["FREE", "MEMBER", "VIP", "VIP_PLUS"];
const DIFF_OPTS = ["začátečník", "mírně pokročilý", "pokročilý"];
const ADMIN_TABS = [
  { k: "videa", label: "Videa", Icon: Film, active: "bg-violet-600 text-white", icon: "text-violet-500" },
  { k: "live", label: "LIVE", Icon: Radio, active: "bg-red-600 text-white", icon: "text-red-500" },
  { k: "vyzva", label: "Výzva", Icon: Flame, active: "bg-amber-500 text-white", icon: "text-amber-500" },
  { k: "rozvrh", label: "Rozvrh", Icon: CalendarDays, active: "bg-sky-600 text-white", icon: "text-sky-500" },
  { k: "rezervace", label: "Rezervace", Icon: CalendarCheck, active: "bg-emerald-600 text-white", icon: "text-emerald-500" },
  { k: "dochazka", label: "Docházka", Icon: ClipboardList, active: "bg-cyan-600 text-white", icon: "text-cyan-500" },
  { k: "faktury", label: "Lekce", Icon: Dumbbell, active: "bg-green-700 text-white", icon: "text-green-600" },
  { k: "clenove", label: "Členové", Icon: Users, active: "bg-blue-600 text-white", icon: "text-blue-500" },
  { k: "recenze", label: "Recenze", Icon: Star, active: "bg-orange-500 text-white", icon: "text-orange-500" },
  { k: "newsletter", label: "Newsletter", Icon: Mail, active: "bg-teal-600 text-white", icon: "text-teal-500" },
  { k: "zpravy", label: "Zprávy", Icon: Send, active: "bg-sky-700 text-white", icon: "text-sky-600" },
  { k: "pruvodce", label: "Průvodce", Icon: Compass, active: "bg-fuchsia-600 text-white", icon: "text-fuchsia-500" },
  { k: "blog", label: "Blog", Icon: FileText, active: "bg-rose-600 text-white", icon: "text-rose-500" },
  { k: "produkty", label: "Produkty", Icon: Package, active: "bg-slate-700 text-white", icon: "text-slate-500" },
  { k: "analytika", label: "Web", Icon: BarChart3, active: "bg-indigo-600 text-white", icon: "text-indigo-500" },
  { k: "celkem", label: "Celkem", Icon: Sigma, active: "bg-green-700 text-white", icon: "text-green-600" },
  { k: "ucetnictvi", label: "Účetnictví", Icon: FileText, active: "bg-green-700 text-white", icon: "text-green-600" },
];
// Hlavní skupiny (2. úroveň = podzáložky). Denní provoz první.
const ADMIN_GROUPS = [
  { k: "dnes", label: "Dnešek", Icon: LayoutDashboard, active: "bg-brand-dark text-white", icon: "text-gray-500", tabs: ["dnes"] },
  { k: "provoz", label: "Provoz", Icon: CalendarDays, active: "bg-sky-600 text-white", icon: "text-sky-500", tabs: ["rozvrh", "rezervace", "dochazka"] },
  { k: "penize", label: "Peníze", Icon: Receipt, active: "bg-green-700 text-white", icon: "text-green-600", tabs: ["faktury", "analytika", "celkem", "ucetnictvi"] },
  { k: "obsah", label: "Obsah", Icon: Film, active: "bg-violet-600 text-white", icon: "text-violet-500", tabs: ["videa", "live", "vyzva", "blog", "produkty"] },
  { k: "lide", label: "Lidé", Icon: Users, active: "bg-blue-600 text-white", icon: "text-blue-500", tabs: ["clenove", "recenze", "newsletter", "zpravy", "pruvodce"] },
];
// Barvy dlaždic produktů (klíč → třídy pozadí/ikony)
const PRODUCT_ACCENTS: Record<string, { bg: string; icon: string }> = {
  blue: { bg: "bg-blue-50", icon: "text-blue-600" },
  violet: { bg: "bg-violet-50", icon: "text-violet-600" },
  amber: { bg: "bg-amber-50", icon: "text-amber-600" },
  emerald: { bg: "bg-emerald-50", icon: "text-emerald-600" },
  rose: { bg: "bg-rose-50", icon: "text-rose-600" },
};
// Stavy rezervace (životní cyklus)
const BOOKING_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Čeká na potvrzení", cls: "bg-amber-100 text-amber-700" },
  confirmed: { label: "Potvrzeno", cls: "bg-blue-100 text-blue-700" },
  completed: { label: "Proběhla", cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { label: "Zrušeno včas", cls: "bg-gray-100 text-gray-500" },
  no_show: { label: "Storno – poplatek", cls: "bg-red-100 text-red-700" },
};
function bookingStatusMeta(s: string) {
  return BOOKING_STATUS[s] ?? { label: s, cls: "bg-gray-100 text-gray-500" };
}

function slugifyVideo(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 50);
}
function toArr(s: string): string[] {
  return s.split(",").map((x) => x.trim()).filter(Boolean);
}
// ── Zprávy klientům: pomocné funkce ──────────────────────────────────────────
// Křestní jméno z celého jména.
function firstNameOf(full: string): string {
  return (full || "").trim().split(/\s+/)[0] || "";
}
// Přibližný 5. pád (oslovení) z křestního jména – jen bezpečné případy.
// Když si nejsme jistí, vrátíme jméno beze změny (líp než špatný tvar).
// U reálných klientů je stejně vyplněný `oslic` ze SQL, tahle funkce je fallback.
function vocativeCs(first: string): string {
  const n = (first || "").trim();
  if (!n) return "";
  const low = n.toLowerCase();
  if (low.endsWith("ka")) return n.slice(0, -2) + "ko"; // Veronika→Veroniko, Monika→Moniko
  if (low.endsWith("ra")) return n.slice(0, -2) + "ro"; // Bára→Báro, Klára→Kláro
  if (low.endsWith("a")) return n.slice(0, -1) + "o";    // Jana→Jano, Dita→Dito
  return n; // mužská/ostatní – raději beze změny (ať to nepůsobí jako pěst na oko)
}
// HTML escape pro text od uživatele vkládaný do e-mailu.
function escHtml(s: string): string {
  return (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// Výchozí znění e-mailu o zdražení – verze tykání a vykání.
const MSG_DEFAULT_TY = `Ahoj {jmeno}, přeju Ti klidný konec roku a díky za naši spolupráci. Zároveň Ti chci dát vědět o jedné změně od ledna.

Srovnatelné lekce se v okolí běžně pohybují mezi 800 a 2000 Kč za hodinu. Po letech praxe, denního vzdělávání a při mém časovém vytížení je férové říct, že jsem svou cenu měl dlouhodobě nastavenou špatně — nízko. Zjistil jsem to až po pořádné analýze trhu. Vím, že je to větší skok, ale je to prostě dorovnání toho, co dnes nabízím.

Cena individuální lekce je nově {cena_novi} Kč/h. {sleva}

Časy i všechno ostatní zůstává při starém. Kdyby Ti k tomu něco vrtalo hlavou, klidně se ozvi.

A ještě jedna příjemná věc do budoucna: během roku začnu natáčet videa pro svůj online projekt POHYB DOMA. Zatím tam žádná nejsou, ale videa, která spolu uděláme na hodinách, si pak budeš moct volně prohlížet na svém profilu (pošlu Ti na něj QR kód) — klidně i v telefonu, když si web uložíš jako apku. A protože je to můj online projekt, budeš ho mít jako stálý klient v rámci členství zadarmo. Vznikat to bude pomalu a po vlnách, protože jsem teď hodně pracovně vytížený, ale budu se snažit, aby to šlo co nejrychleji.

{podpis}`;
const MSG_DEFAULT_VY = `Dobrý den, {jmeno}, přeji Vám klidný konec roku a děkuji za naši spolupráci. Zároveň Vám chci dát vědět o jedné změně od ledna.

Srovnatelné lekce se v okolí běžně pohybují mezi 800 a 2000 Kč za hodinu. Po letech praxe, denního vzdělávání a při mém časovém vytížení je férové říct, že jsem svou cenu měl dlouhodobě nastavenou špatně — nízko. Zjistil jsem to až po pořádné analýze trhu. Vím, že je to větší skok, ale je to prostě dorovnání toho, co dnes nabízím.

Cena individuální lekce je nově {cena_novi} Kč/h. {sleva}

Časy i vše ostatní zůstává při starém. Kdyby Vám k tomu něco vrtalo hlavou, klidně se ozvěte.

A ještě jedna příjemná věc do budoucna: během roku začnu natáčet videa pro svůj online projekt POHYB DOMA. Zatím tam žádná nejsou, ale videa, která spolu uděláme na hodinách, si pak budete moct volně prohlížet na svém profilu (pošlu Vám na něj QR kód) — klidně i v telefonu, když si web uložíte jako apku. A protože je to můj online projekt, budete ho mít jako stálý klient v rámci členství zadarmo. Vznikat to bude pomalu a po vlnách, protože jsem teď hodně pracovně vytížený, ale budu se snažit, aby to šlo co nejrychleji.

{podpis}`;
// Verze výchozího textu – zvyš při každé změně MSG_DEFAULT_*, ať se uložená stará šablona
// v prohlížeči ignoruje (ceny a úpravy u klientů zůstávají).
const MSG_DRAFT_VERSION = 4;
// Proměnné nabízené v editoru (klikací značky).
const MSG_VARS: { token: string; label: string }[] = [
  { token: "{jmeno}", label: "Jméno" },
  { token: "{cena}", label: "Cena" },
  { token: "{cena_novi}", label: "Cena pro nové" },
  { token: "{sluzba}", label: "Služba" },
  { token: "{platnost}", label: "Platnost" },
  { token: "{sleva}", label: "Sleva + cena" },
  { token: "{podpis}", label: "Podpis" },
];
// Doplní 30 denních sloupců (i prázdné dny) z řídké série {d,n}.
function daily30(series: { d: string; n: number }[]): { label: string; n: number }[] {
  const map = new Map(series.map((x) => [x.d, x.n]));
  const out: { label: string; n: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    out.push({ label: String(dt.getDate()), n: map.get(key) ?? 0 });
  }
  return out;
}

const HOURS = [
  "08:00", "09:00", "10:00", "11:00", "12:00", "13:00",
  "14:00", "15:00", "16:00", "17:00", "18:00",
];
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

// "2026-07-04" → "so 4. 7. 2026" (s názvem dne)
function fmtDateCs(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
}

type WeeklyRow = { weekday: number; time: string; is_free: boolean };
type EventRow = {
  id: string;
  date: string;
  title: string;
  kind: string;
  time: string | null;
  end_time: string | null;
  location: string | null;
  description: string | null;
  price_kc: number | null;
  color: string | null;
};
type OverrideRow = {
  id: string;
  date: string;
  time: string;
  status: "free" | "booked";
};
type Member = {
  id: string;
  email: string | null;
  full_name: string | null;
  tier: string;
  tier_since: string | null;
  tier_until: string | null;
  bonus_days: number | null;
};
type Booking = {
  id: string;
  service_name: string;
  date: string;
  time: string;
  mode: string;
  municipality: string | null;
  address: string | null;
  reason: string | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string | null;
  bill_name: string | null;
  bill_address: string | null;
  bill_ico: string | null;
  bill_dic: string | null;
  price_kc: number;
  status: string;
  created_at: string;
};
type LessonRow = {
  id: string;
  date: string;
  time: string;
  client_name: string;
  note: string | null;
  price_kc: number | null;
  service_key?: string | null;
  recurring?: boolean;
  block?: boolean; // pravidelný blok (MS GEM, kroužek…) – jen blokuje kalendář, nefakturuje se
  cancel_state?: string | null; // null=aktivní, 'cancelled'=zrušeno včas (neplatí), 'late'=pozdě omluveno (platí)
  cancelled_by?: string | null; // kdo zrušil (porovnáním s adminem „já" vs „klient")
};
type RecurringRow = {
  id: string;
  client_name: string;
  weekday: number;
  time: string;
  price_kc: number | null;
  note: string | null;
  active: boolean;
  service_key?: string | null;
  since?: string | null;
  until?: string | null;
};
type RecurringBreak = { id: string; start_date: string; end_date: string; label: string | null };
type ServiceCatalog = { key: string; label: string; admin_label?: string | null; unit: string; intro_term: string | null; price: number; bill_mode: string; active: boolean; position: number };
type ClientPrice = { client_name: string; service_key: string; price: number };
type PriceChange = { service_key: string; from_date: string; price: number };
type ClientRow = { id: string; name: string; email: string | null; note: string | null; bill_group: string | null; tone?: string | null; oslic?: string | null };
type InvoiceRow = {
  id: string; number: number; token: string; payer_name: string; bill_name: string | null;
  address: string | null; ico: string | null; dic: string | null; email: string | null; month: string;
  issued_on: string; due_on: string; amount: number; vs: string;
  intro: string | null;
  lines: { date: string; what: string; amount: number }[];
  status: string; sent_at: string | null; paid_at: string | null; storno_at?: string | null;
  delivery_status?: string | null; delivered_at?: string | null; bounced_at?: string | null; opened_at?: string | null;
};
type BlockRow = { id: string; weekday: number; start_time: string; end_time: string; label: string; category: string; note: string | null; active: boolean; price_kc: number | null; bill_mode: string | null };
// Barvy typů lekcí/bloků v rozvrhu (hex kvůli inline stylu na časové ose)
const CAT_COLORS: Record<string, string> = {
  fitness: "#0f766e",   // klientská lekce – tyrkysová
  rezervace: "#1976ff", // web rezervace – modrá
  msgem: "#c2410c",     // MS GEM – oranžová
  tenis: "#b45309",     // příprava tenistů – jantarová
  skolka: "#be185d",    // tenis s EMESKOU (MŠ) – růžová
  krouzek: "#4d7c0f",   // kroužek – zelená
  kruhac: "#6d28d9",    // kruhový trénink – fialová
  jine: "#475569",      // ostatní – šedá
};
const CAT_LABELS: Record<string, string> = {
  msgem: "MS GEM", tenis: "Příprava tenistů", skolka: "Tenis s EMESKOU (MŠ)", krouzek: "Kroužek", kruhac: "Kruhový trénink", jine: "Jiné",
};
// Tři cenové úrovně individuální lekce (service_key u pravidelných lekcí).
const IND_LEVELS = [
  { key: "fitness",    short: "Nový",           label: "Individuální lekce – nový klient",            hint: "kotva 1500 od 1/2027" },
  { key: "ind_staly",  short: "Stálý",          label: "Individuální lekce – stálý klient",           hint: "1200 od 1/2027" },
  { key: "ind_kruhac", short: "Stálý + kruháč", label: "Individuální lekce – stálý klient + kruháč",  hint: "1000 od 1/2027" },
] as const;
// Datumový zlom úrovní: nová cena platí OD tohoto dne, prosinec 2026 a dřív zůstává beze změny.
const LEVEL_ROLLOVER = "2027-01-01";
const LEVEL_PREV_END = "2026-12-31";
type ReviewRow = {
  id: string;
  author_name: string;
  place: string | null;
  rating: number;
  text: string;
  approved: boolean;
  position: number | null;
  created_at: string;
};
type ProductRow = {
  id: string;
  slug: string | null;
  name: string;
  tagline: string;
  description: string;
  price: string;
  accent: string;
  published: boolean;
  position: number;
};

export default function AdminPage() {
  const supabase = createClient();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  const [weekly, setWeekly] = useState<WeeklyRow[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [lessonNotes, setLessonNotes] = useState<{ date: string; time: string; note: string }[]>([]);
  const [billingMap, setBillingMap] = useState<{ name: string; bill_to: string }[]>([]);
  const [famMember, setFamMember] = useState("");
  const [famPayer, setFamPayer] = useState("");
  const [paidRefs, setPaidRefs] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState<{ id: string; month: string; client: string; label: string; amount_kc: number }[]>([]);
  // Fakturace: údaje plátců + vystavené faktury
  const [billProfiles, setBillProfiles] = useState<{ name: string; bill_name: string | null; address: string | null; ico: string | null; dic: string | null; email: string | null; monthly_fixed?: boolean; fixed_label?: string | null }[]>([]);
  const [invoiceSkip, setInvoiceSkip] = useState<{ month: string; payer_name: string }[]>([]);
  const [previewDoc, setPreviewDoc] = useState<InvoiceDocData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [invCfg, setInvCfg] = useState<{ due_days: number; next_number: number; intro_note: string | null } | null>(null);
  const [invBusy, setInvBusy] = useState(false);
  // Storno faktury – potvrzení přepsáním náhodného kódu
  const [stornoInv, setStornoInv] = useState<InvoiceRow | null>(null);
  const [invStornoCode, setInvStornoCode] = useState("");
  const [invStornoTyped, setInvStornoTyped] = useState("");
  const [serviceCatalog, setServiceCatalog] = useState<ServiceCatalog[]>([]);
  const [clientPrices, setClientPrices] = useState<ClientPrice[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceChange[]>([]);
  const [cenikSvc, setCenikSvc] = useState("fitness");
  const [newSvcLabel, setNewSvcLabel] = useState("");
  const [newSvcTerm, setNewSvcTerm] = useState("");
  const [newSvcPrice, setNewSvcPrice] = useState("");
  const [pcDate, setPcDate] = useState("");
  const [pcPrice, setPcPrice] = useState("");
  const [cenikNewName, setCenikNewName] = useState("");
  // Formulář na mimořádnou položku
  const [exClient, setExClient] = useState("");
  const [exLabel, setExLabel] = useState("");
  const [exAmount, setExAmount] = useState("");
  const [recurring, setRecurring] = useState<RecurringRow[]>([]);
  const [breaks, setBreaks] = useState<RecurringBreak[]>([]);
  const [brkFrom, setBrkFrom] = useState("");
  const [brkTo, setBrkTo] = useState("");
  const [brkLabel, setBrkLabel] = useState("");
  // Volno/zavřeno: je daný den v některém rozsahu volna? (vypne pravidelné lekce)
  const isBreakDay = (dk: string) => breaks.some((b) => dk >= b.start_date && dk <= b.end_date);
  const [recCancels, setRecCancels] = useState<{ recurring_id: string; date: string; cancelled_by: string | null; moved: boolean; billed: boolean }[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  // ── Zprávy klientům (hromadné + personalizované maily) ──
  const [msgSubject, setMsgSubject] = useState("Úprava cen od ledna 2027");
  const [msgBodyTy, setMsgBodyTy] = useState(MSG_DEFAULT_TY);
  const [msgBodyVy, setMsgBodyVy] = useState(MSG_DEFAULT_VY);
  const [msgHeader, setMsgHeader] = useState(true);
  const [msgHeaderTitle, setMsgHeaderTitle] = useState("");
  const [msgSluzba, setMsgSluzba] = useState("Lekce");
  const [msgCenaNovi, setMsgCenaNovi] = useState("1500");
  const [msgPlatnost, setMsgPlatnost] = useState("");
  const [msgTo, setMsgTo] = useState<Set<string>>(new Set());
  const [msgPrice, setMsgPrice] = useState<Record<string, string>>({});
  const [msgOverride, setMsgOverride] = useState<Record<string, string>>({});
  const [msgEmailOverride, setMsgEmailOverride] = useState<Record<string, string>>({});
  const [msgKruhac, setMsgKruhac] = useState<Record<string, boolean>>({});
  const [msgBulkPrice, setMsgBulkPrice] = useState("");
  const [msgOpenId, setMsgOpenId] = useState<string | null>(null);
  const [msgActive, setMsgActive] = useState<"ty" | "vy">("ty");
  const [msgBusy, setMsgBusy] = useState(false);
  const [msgStatus, setMsgStatus] = useState<{ kind: "info" | "ok" | "err"; text: string } | null>(null);
  const [msgSent, setMsgSent] = useState<Record<string, number>>({}); // id klienta → čas posledního úspěšného odeslání (ms)
  type DelivRow = { status: string | null; last_subject: string | null; delivered_at: string | null; opened_at: string | null; bounced_at: string | null };
  const [msgDelivery, setMsgDelivery] = useState<Record<string, DelivRow>>({}); // lowercase e-mail → stav doručení z webhooků
  const [msgDelivBusy, setMsgDelivBusy] = useState(false);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const zpravyLoaded = useRef(false);
  const [vidUploading, setVidUploading] = useState<string | null>(null); // id klienta, kterému se právě nahrává osobní video
  const [inviteBusy, setInviteBusy] = useState<string | null>(null); // id klienta, pro kterého se právě chystá pozvánka
  const [invite, setInvite] = useState<{ name: string; url: string; qr: string } | null>(null); // otevřený QR modal
  const [inviteCopied, setInviteCopied] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [editRecId, setEditRecId] = useState<string | null>(null);
  const [edWeekday, setEdWeekday] = useState("1");
  const [edTime, setEdTime] = useState("15:00");
  const [edPrice, setEdPrice] = useState("1000");
  const [edClient, setEdClient] = useState("");
  const [edSince, setEdSince] = useState("");
  const [edUntil, setEdUntil] = useState("");
  const [recClient, setRecClient] = useState("");
  const [recWeekday, setRecWeekday] = useState("1");
  const [recTime, setRecTime] = useState("15:00");
  const [recPrice, setRecPrice] = useState("1000");
  // Pravidelné bloky (MS GEM, kroužky…)
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [blockCancels, setBlockCancels] = useState<{ block_id: string; date: string }[]>([]);
  const [blkWeekday, setBlkWeekday] = useState("1");
  const [blkStart, setBlkStart] = useState("14:00");
  const [blkEnd, setBlkEnd] = useState("18:00");
  const [blkLabel, setBlkLabel] = useState("");
  const [blkCategory, setBlkCategory] = useState("msgem");
  const [blkPrice, setBlkPrice] = useState("");
  const [blkMode, setBlkMode] = useState("per_lesson");
  // Úprava bloku (den/čas/název/typ/cena)
  const [editBlockId, setEditBlockId] = useState<string | null>(null);
  const [ebWeekday, setEbWeekday] = useState("1");
  const [ebStart, setEbStart] = useState("14:00");
  const [ebEnd, setEbEnd] = useState("18:00");
  const [ebLabel, setEbLabel] = useState("");
  const [ebCategory, setEbCategory] = useState("msgem");
  const [ebPrice, setEbPrice] = useState("");
  const [ebMode, setEbMode] = useState("per_lesson");
  // Skupinové lekce: soupiska lidí + docházka
  const [blockMembers, setBlockMembers] = useState<{ id: string; block_id: string; name: string }[]>([]);
  const [blockAttendance, setBlockAttendance] = useState<{ block_id: string; date: string; name: string }[]>([]);
  const [newMemberName, setNewMemberName] = useState<Record<string, string>>({});
  // Podzáložka ve Stálých klientech
  const [klientTab, setKlientTab] = useState<"individ" | "skupiny">("individ");
  const [invMonth, setInvMonth] = useState<string>(() => new Date().toLocaleDateString("sv-SE").slice(0, 7)); // "YYYY-MM"
  const [editIntroId, setEditIntroId] = useState<string | null>(null);
  const [editIntroText, setEditIntroText] = useState("");
  const [finView, setFinView] = useState<"prehled" | "mesic" | "individualy" | "skupinovky" | "celkem" | "fakturace" | "nedoplatky" | "analyza" | "cenik" | "archiv" | "ucetnictvi">("prehled");
  const [ucetMonths, setUcetMonths] = useState<string[]>(() => [new Date().toISOString().slice(0, 7)]); // vybrané měsíce "YYYY-MM" pro záložku Účetnictví (1, více, nebo celý rok)
  const [prodView, setProdView] = useState<"ind" | "grp">("ind");
  const [prodSrc, setProdSrc] = useState<string | null>(null); // filtr zdroje příjmu v Rozboru (null = vše)
  // Okamžitý tooltip nad dílem sloupce ve stacked grafu (nahrazuje pomalý černý title)
  const [barTip, setBarTip] = useState<{ x: number; y: number; label: string; month: string; amount: number } | null>(null);
  const [analPeriod, setAnalPeriod] = useState<"all" | "year" | "12m" | "6m" | "3m" | "1m" | "custom" | "months">("12m");
  const [analFrom, setAnalFrom] = useState("");
  const [analTo, setAnalTo] = useState("");
  const [analMonths, setAnalMonths] = useState<string[]>([]); // vybrané měsíce "YYYY-MM" (toggle) pro Rozbor
  const [celkemPeriod, setCelkemPeriod] = useState<"mesic" | "3m" | "6m" | "12m" | "rok" | "vse">("rok");
  const [bookView, setBookView] = useState<"aktivni" | "probehle" | "propadle">("aktivni");
  const [dochKind, setDochKind] = useState<"ind" | "grp">("ind");
  const [dochView, setDochView] = useState<"klienti" | "dny" | "lekce">("klienti");
  const [dochMonth, setDochMonth] = useState<string>(() => new Date().toLocaleDateString("sv-SE").slice(0, 7)); // "YYYY-MM"
  const [archClient, setArchClient] = useState("");
  const [subscribers, setSubscribers] = useState<{ id: string; email: string; created_at: string }[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [kickId, setKickId] = useState<string | null>(null);
  const [kickCode, setKickCode] = useState("");
  const [kickInput, setKickInput] = useState("");
  const [kickBusy, setKickBusy] = useState(false);
  // Storno rezervace s opsáním kódu
  const [stornoId, setStornoId] = useState<string | null>(null);
  const [stornoCode, setStornoCode] = useState("");
  const [stornoInput, setStornoInput] = useState("");
  const [stornoBusy, setStornoBusy] = useState(false);

  // Onboarding průvodce
  type OnbStep = { id: number; position: number; title: string; body: string; image_url: string | null; cx: number; cy: number; radius: number; href: string | null };
  const [onbSteps, setOnbSteps] = useState<OnbStep[]>([]);
  const [obTitle, setObTitle] = useState("");
  const [obBody, setObBody] = useState("");
  const [obHref, setObHref] = useState("");
  const [obImage, setObImage] = useState<string | null>(null);
  const [obCx, setObCx] = useState(50);
  const [obCy, setObCy] = useState(50);
  const [obRadius, setObRadius] = useState(10);
  const [obEditId, setObEditId] = useState<number | null>(null);
  const [obUploading, setObUploading] = useState(false);

  // Analytika
  type Stats = {
    members: { total: number; free: number; member: number; vip: number; vip_plus: number };
    reg7: number; reg30: number; reg_daily: { d: string; n: number }[];
    bookings: { total: number; last7: number; last30: number };
    minutes30: number; active7: number; subscribers: number; brags: number; challenges_done: number;
    top_videos: { slug: string; minutes: number }[];
    pv: { total30: number; today: number; daily: { d: string; n: number }[]; top: { path: string; n: number }[] };
  };
  const [analytics, setAnalytics] = useState<Stats | null>(null);

  // Dárkové kódy
  type GiftCode = { code: string; tier: string; months: number; redeemed: boolean; redeemed_at: string | null; created_at: string };
  const [giftTier, setGiftTier] = useState("member");
  const [giftMonths, setGiftMonths] = useState(1);
  const [lastGift, setLastGift] = useState<string | null>(null);
  const [giftCodes, setGiftCodes] = useState<GiftCode[]>([]);
  const [giftPaid, setGiftPaid] = useState(true);

  // Finance
  type FinEntry = { id: number; kind: string; category: string; amount_kc: number; note: string | null; at: string };
  const [finEntries, setFinEntries] = useState<FinEntry[]>([]);
  const [finKind, setFinKind] = useState<"income" | "expense">("income");
  const [finCat, setFinCat] = useState("MEMBER");
  const [finAmount, setFinAmount] = useState("");
  const [finNote, setFinNote] = useState("");
  const [finDate, setFinDate] = useState("");
  const [showFinList, setShowFinList] = useState(false);
  const [editFinId, setEditFinId] = useState<number | null>(null); // který ruční záznam se právě upravuje
  // Rychlé zadání měsíčního příjmu odjinud (fitko apod.) v kartě Faktury
  const [extCat, setExtCat] = useState("Kurz");
  const [extAmount, setExtAmount] = useState("");
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [tab, setTab] = useState<string>("dnes");
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  // Po refreshi zůstaň na stejné záložce (uloženo v prohlížeči)
  useEffect(() => {
    try { const t = localStorage.getItem("pd_admin_tab"); if (t) setTab(t); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("pd_admin_tab", tab); } catch { /* ignore */ }
  }, [tab]);
  // Zprávy: rozpracovaná kampaň (ceny, úpravy textu, výběr…) přežije refresh – uloženo v prohlížeči.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("pd_zpravy_draft");
      if (raw) {
        const d = JSON.parse(raw);
        const sameVer = d.v === MSG_DRAFT_VERSION; // stará verze šablony → nech výchozí text z kódu
        if (typeof d.subject === "string") setMsgSubject(d.subject);
        if (sameVer && typeof d.bodyTy === "string") setMsgBodyTy(d.bodyTy);
        if (sameVer && typeof d.bodyVy === "string") setMsgBodyVy(d.bodyVy);
        if (typeof d.header === "boolean") setMsgHeader(d.header);
        if (typeof d.headerTitle === "string") setMsgHeaderTitle(d.headerTitle);
        if (typeof d.sluzba === "string") setMsgSluzba(d.sluzba);
        if (typeof d.cenaNovi === "string") setMsgCenaNovi(d.cenaNovi);
        if (typeof d.platnost === "string") setMsgPlatnost(d.platnost);
        if (d.price && typeof d.price === "object") setMsgPrice(d.price);
        if (d.override && typeof d.override === "object") setMsgOverride(d.override);
        if (d.emailOverride && typeof d.emailOverride === "object") setMsgEmailOverride(d.emailOverride);
        if (d.kruhac && typeof d.kruhac === "object") setMsgKruhac(d.kruhac);
        if (d.sent && typeof d.sent === "object") setMsgSent(d.sent);
        if (Array.isArray(d.to)) setMsgTo(new Set(d.to as string[]));
      }
    } catch { /* ignore */ }
    zpravyLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!zpravyLoaded.current) return;
    try {
      localStorage.setItem("pd_zpravy_draft", JSON.stringify({
        subject: msgSubject, bodyTy: msgBodyTy, bodyVy: msgBodyVy,
        header: msgHeader, headerTitle: msgHeaderTitle, sluzba: msgSluzba,
        cenaNovi: msgCenaNovi, platnost: msgPlatnost,
        price: msgPrice, override: msgOverride, emailOverride: msgEmailOverride,
        kruhac: msgKruhac, sent: msgSent, to: Array.from(msgTo),
      }));
    } catch { /* ignore */ }
  }, [msgSubject, msgBodyTy, msgBodyVy, msgHeader, msgHeaderTitle, msgSluzba, msgCenaNovi, msgPlatnost, msgPrice, msgOverride, msgEmailOverride, msgKruhac, msgSent, msgTo]);

  // Produkty (editace dlaždic na /produkty)
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [prEditId, setPrEditId] = useState<string | null>(null);
  const [prName, setPrName] = useState("");
  const [prSlug, setPrSlug] = useState("");
  const [prTagline, setPrTagline] = useState("");
  const [prDesc, setPrDesc] = useState("");
  const [prPrice, setPrPrice] = useState("");
  const [prAccent, setPrAccent] = useState("blue");
  const [prPosition, setPrPosition] = useState("0");
  const [prPublished, setPrPublished] = useState(false);

  // Formulář nového videa
  const [viTitle, setViTitle] = useState("");
  const [viDesc, setViDesc] = useState("");
  const [viAccess, setViAccess] = useState<AccessLevel>("FREE");
  const [viDiff, setViDiff] = useState("začátečník");
  const [viDur, setViDur] = useState("");
  const [viCf, setViCf] = useState("");
  const [viTags, setViTags] = useState("");
  const [viCaution, setViCaution] = useState("");
  const [viBody, setViBody] = useState<string[]>([]);
  const [viSystems, setViSystems] = useState<string[]>([]);
  const [viProps, setViProps] = useState<string[]>([]);
  const [viGoal, setViGoal] = useState<string[]>([]);
  const [viUnsuitable, setViUnsuitable] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const togArr = (arr: string[], set: (v: string[]) => void, val: string) =>
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);

  // LIVE streamy
  type StreamRow = { id: string; title: string; description: string | null; embed_url: string | null; recording_url: string | null; starts_at: string };
  const [streams, setStreams] = useState<StreamRow[]>([]);
  const [stTitle, setStTitle] = useState("");
  const [stDesc, setStDesc] = useState("");
  const [stWhen, setStWhen] = useState("");
  const [stEmbed, setStEmbed] = useState("");
  const [stRec, setStRec] = useState("");

  // Měsíční výzva
  type ChallengeRow = { id: string; title: string; body: string | null; video_uid?: string | null };
  const [challenge, setChallenge] = useState<ChallengeRow | null>(null);
  const [chTitle, setChTitle] = useState("");
  const [chBody, setChBody] = useState("");
  const [chVideo, setChVideo] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Formulář nové recenze
  const [rvName, setRvName] = useState("");
  const [rvPlace, setRvPlace] = useState("");
  const [rvRating, setRvRating] = useState("5");
  const [rvText, setRvText] = useState("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Formulář nové akce
  const [evDate, setEvDate] = useState("");
  const [evTitle, setEvTitle] = useState("");
  const [evKind, setEvKind] = useState("Workshop");
  const [evTime, setEvTime] = useState("");
  const [evLocation, setEvLocation] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evPrice, setEvPrice] = useState("");

  // Formulář nové výjimky
  const [ovDate, setOvDate] = useState("");
  const [ovTime, setOvTime] = useState("08:00");
  const [ovStatus, setOvStatus] = useState<"free" | "booked">("free");

  const admin = isAdminEmail(user?.email);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setChecking(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = useCallback(async () => {
    const [w, b, e, o, s, m, r, v, st, ch] = await Promise.all([
      supabase.from("availability_weekly").select("weekday,time,is_free"),
      supabase.from("bookings").select("*").order("date").order("time"),
      supabase.from("events").select("*").order("date"),
      supabase.from("availability_overrides").select("*").order("date"),
      supabase.from("subscribers").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id,email,full_name,tier").order("email"),
      supabase.from("reviews").select("*").order("position", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
      supabase.from("videos").select(VIDEO_COLS).order("position", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
      supabase.from("streams").select("id, title, description, embed_url, recording_url, starts_at").order("starts_at", { ascending: false }),
      supabase.from("challenges").select("id, title, body").eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (w.data) setWeekly(w.data as WeeklyRow[]);
    if (b.data) setBookings(b.data as Booking[]);
    if (e.data) setEvents(e.data as EventRow[]);
    if (o.data) setOverrides(o.data as OverrideRow[]);
    if (s.data) setSubscribers(s.data as { id: string; email: string; created_at: string }[]);
    if (m.data) setMembers(m.data.map((x) => ({
      id: x.id, email: x.email, full_name: x.full_name, tier: x.tier,
      tier_since: null, tier_until: null, bonus_days: 0,
    })));
    if (r.data) setReviews(r.data as ReviewRow[]);
    if (v.data) setVideos(v.data as VideoRow[]);
    if (st.data) setStreams(st.data as StreamRow[]);
    setChallenge((ch.data as ChallengeRow | null) ?? null);

    // Vlastní lekce (plánovač) – samostatně, ať to nespadne, když tabulka ještě není.
    supabase.from("lesson_plans").select("*").order("date").order("time").then(({ data }) => {
      if (data) setLessons(data as LessonRow[]);
    });
    // Stálí klienti (opakované lekce) – samostatně kvůli odolnosti.
    supabase.from("recurring_lessons").select("*").order("weekday").order("time").then(({ data }) => {
      if (data) setRecurring(data as RecurringRow[]);
    });
    supabase.from("recurring_cancellations").select("recurring_id, date, cancelled_by, moved, billed").then(({ data }) => {
      if (data) setRecCancels(data as { recurring_id: string; date: string; cancelled_by: string | null; moved: boolean; billed: boolean }[]);
    });
    // Volno / zavřeno (prázdniny) – vypne pravidelné lekce v rozsahu.
    supabase.from("recurring_breaks").select("*").order("start_date").then(({ data }) => {
      if (data) setBreaks(data as RecurringBreak[]);
    });
    supabase.from("recurring_blocks").select("*").order("weekday").order("start_time").then(({ data }) => {
      if (data) setBlocks(data as BlockRow[]);
    });
    supabase.from("recurring_block_cancellations").select("block_id, date").then(({ data }) => {
      if (data) setBlockCancels(data as { block_id: string; date: string }[]);
    });
    supabase.from("block_members").select("id, block_id, name").order("name").then(({ data }) => {
      if (data) setBlockMembers(data as { id: string; block_id: string; name: string }[]);
    });
    supabase.from("block_attendance").select("block_id, date, name").then(({ data }) => {
      if (data) setBlockAttendance(data as { block_id: string; date: string; name: string }[]);
    });
    supabase.from("clients").select("id, name, email, note, bill_group, tone, oslic").order("name").then(({ data }) => {
      if (data) setClients(data as ClientRow[]);
    });
    supabase.from("billing_map").select("name, bill_to").then(({ data }) => {
      if (data) setBillingMap(data as { name: string; bill_to: string }[]);
    });
    supabase.from("lesson_payments").select("ref").then(({ data }) => {
      if (data) setPaidRefs(new Set((data as { ref: string }[]).map((r) => r.ref)));
    });
    supabase.from("invoice_extras").select("id, month, client, label, amount_kc").then(({ data }) => {
      if (data) setExtras(data as { id: string; month: string; client: string; label: string; amount_kc: number }[]);
    });
    // Fakturace – údaje plátců, nastavení číselníku, vystavené faktury
    supabase.from("billing_profiles").select("name, bill_name, address, ico, dic, email, monthly_fixed, fixed_label").then(({ data }) => {
      if (data) setBillProfiles(data as typeof billProfiles);
    });
    supabase.from("invoice_skip").select("month, payer_name").then(({ data }) => {
      if (data) setInvoiceSkip(data as { month: string; payer_name: string }[]);
    });
    supabase.from("invoice_config").select("due_days, next_number, intro_note").eq("id", 1).maybeSingle().then(({ data }) => {
      if (data) setInvCfg(data as { due_days: number; next_number: number; intro_note: string | null });
    });
    supabase.from("invoices").select("*").order("number", { ascending: false }).then(({ data }) => {
      if (data) setInvoices(data as InvoiceRow[]);
    });
    supabase.from("service_catalog").select("*").order("position").then(({ data }) => {
      if (data) setServiceCatalog(data as ServiceCatalog[]);
    });
    supabase.from("client_service_price").select("client_name, service_key, price").then(({ data }) => {
      if (data) setClientPrices(data as ClientPrice[]);
    });
    supabase.from("service_price_history").select("service_key, from_date, price").then(({ data }) => {
      if (data) setPriceHistory(data as PriceChange[]);
    });
    // Připomínky k jednotlivým lekcím v kalendáři (klíč datum+čas)
    supabase.from("lesson_notes").select("date, time, note").then(({ data }) => {
      if (data) setLessonNotes(data as { date: string; time: string; note: string }[]);
    });
    // Produkty – samostatně, ať admin funguje i bez tabulky products
    supabase.from("products").select("*").order("position").then(({ data }) => {
      if (data) setProducts(data as ProductRow[]);
    });

    // Volitelné novější sloupce – když ještě nejsou v DB, prostě se přeskočí.
    supabase.from("profiles").select("id,tier_since,tier_until,bonus_days").then(({ data }) => {
      if (!data) return;
      const map = new Map((data as { id: string; tier_since: string | null; tier_until: string | null; bonus_days: number | null }[]).map((x) => [x.id, x]));
      setMembers((list) => list.map((mm) => {
        const ex = map.get(mm.id);
        return ex ? { ...mm, tier_since: ex.tier_since, tier_until: ex.tier_until, bonus_days: ex.bonus_days ?? 0 } : mm;
      }));
    });
    supabase.from("challenges").select("id, video_uid").eq("active", true).limit(1).maybeSingle().then(({ data }) => {
      if (data) setChallenge((c) => (c ? { ...c, video_uid: (data as { video_uid: string | null }).video_uid } : c));
    });
    supabase.from("onboarding_steps").select("*").order("position").then(({ data }) => {
      if (data) setOnbSteps(data as OnbStep[]);
    });
    supabase.rpc("admin_stats").then(({ data }) => {
      if (data) setAnalytics(data as Stats);
    });
    supabase.rpc("list_gift_codes").then(({ data }) => {
      if (data) setGiftCodes(data as GiftCode[]);
    });
    supabase.from("finance_entries").select("*").order("at", { ascending: false }).then(({ data }) => {
      if (data) setFinEntries(data as FinEntry[]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addFinance() {
    const amt = Number(finAmount.replace(",", "."));
    if (!amt || amt <= 0) { setError("Zadej částku v Kč."); return; }
    setError(null);
    const { error } = await supabase.from("finance_entries").insert({
      kind: finKind, category: finCat, amount_kc: amt, note: finNote.trim() || null,
      at: finDate || new Date().toISOString().slice(0, 10),
    });
    if (error) { setError("Uložení selhalo (spustil jsi finance.sql?): " + error.message); return; }
    setFinAmount(""); setFinNote("");
    const { data } = await supabase.from("finance_entries").select("*").order("at", { ascending: false });
    if (data) setFinEntries(data as FinEntry[]);
  }
  async function delFinance(id: number) {
    if (editFinId === id) { setEditFinId(null); setFinAmount(""); setFinNote(""); }
    setFinEntries((e) => e.filter((x) => x.id !== id));
    await supabase.from("finance_entries").delete().eq("id", id);
  }
  // Úprava existujícího ručního záznamu (příjem/výdaj)
  async function updateFinance(id: number, patch: { kind?: string; category?: string; amount_kc?: number; note?: string | null; at?: string }) {
    setFinEntries((e) => e.map((x) => (x.id === id ? { ...x, ...patch } as FinEntry : x)));
    await supabase.from("finance_entries").update(patch).eq("id", id);
  }
  // Uloží nový NEBO upravovaný ruční záznam (podle editFinId)
  async function saveFinance() {
    const amt = Number(finAmount.replace(",", "."));
    if (!amt || amt <= 0) { setError("Zadej částku v Kč."); return; }
    setError(null);
    const at = finDate || new Date().toISOString().slice(0, 10);
    if (editFinId != null) {
      await updateFinance(editFinId, { kind: finKind, category: finCat, amount_kc: amt, note: finNote.trim() || null, at });
      setEditFinId(null);
    } else {
      const { error } = await supabase.from("finance_entries").insert({ kind: finKind, category: finCat, amount_kc: amt, note: finNote.trim() || null, at });
      if (error) { setError("Uložení selhalo (spustil jsi finance.sql?): " + error.message); return; }
      const { data } = await supabase.from("finance_entries").select("*").order("at", { ascending: false });
      if (data) setFinEntries(data as FinEntry[]);
    }
    setFinAmount(""); setFinNote("");
  }
  function startEditFinance(e: FinEntry) {
    setEditFinId(e.id);
    setFinKind(e.kind === "expense" ? "expense" : "income");
    setFinCat(e.category);
    setFinAmount(String(Math.round(Number(e.amount_kc))));
    setFinNote(e.note || "");
    setFinDate(String(e.at).slice(0, 10));
  }
  function cancelEditFinance() { setEditFinId(null); setFinAmount(""); setFinNote(""); }

  // Rychlý měsíční příjem odjinud (fitko apod.) – zapíše se k 1. dni vybraného měsíce.
  async function addExternalIncome() {
    const amt = Number(extAmount.replace(",", "."));
    if (!amt || amt <= 0) { setError("Zadej částku v Kč."); return; }
    setError(null);
    const { error } = await supabase.from("finance_entries").insert({
      kind: "income", category: extCat, amount_kc: amt, note: null, at: `${invMonth}-01`,
    });
    if (error) { setError("Uložení selhalo (spustil jsi finance.sql?): " + error.message); return; }
    setExtAmount("");
    const { data } = await supabase.from("finance_entries").select("*").order("at", { ascending: false });
    if (data) setFinEntries(data as FinEntry[]);
  }

  // Vystaví fakturu pro klienta za vybraný měsíc – otevře ji v novém okně k tisku/PDF.
  async function openInvoice(clientName: string, lines: { date: string; what: string; amount: number }[], seq: number, monthKey?: string) {
    if (!invoiceConfigured()) {
      setError("Nejdřív vyplň fakturační údaje v src/lib/invoice-config.ts (jméno + IBAN nebo číslo účtu).");
      return;
    }
    const s = INVOICE_SUPPLIER;
    const total = lines.reduce((a, l) => a + l.amount, 0);
    const num = `${INVOICE_SETTINGS.numberPrefix}${(monthKey ?? invMonth).replace("-", "")}${String(seq).padStart(2, "0")}`;
    const today = new Date();
    const due = new Date(); due.setDate(due.getDate() + INVOICE_SETTINGS.dueDays);
    const fmt = (d: Date) => d.toLocaleDateString("cs-CZ");
    let qrImg = "";
    if (s.iban) {
      try {
        qrImg = await QRCode.toDataURL(spdString({ iban: s.iban, amountKc: total, vs: num, message: `Faktura ${num}` }), { margin: 1, width: 220 });
      } catch { /* QR se nepovedlo – faktura půjde i bez něj */ }
    }
    const rows = lines.map((l) =>
      `<tr><td>${escapeHtml(fmtDateCs(l.date))}</td><td>${escapeHtml(l.what)}</td><td class="r">${l.amount.toLocaleString("cs-CZ")} Kč</td></tr>`
    ).join("");
    const dphNote = INVOICE_SETTINGS.vatPayer ? "" : "<p class=\"muted\">Neplátce DPH.</p>";
    const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><title>Faktura ${num}</title>
<style>
  *{box-sizing:border-box} body{font-family:system-ui,Arial,sans-serif;color:#1a2b4a;max-width:800px;margin:24px auto;padding:0 24px}
  h1{font-size:22px;margin:0 0 4px} .muted{color:#667;font-size:13px}
  .top{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;margin-top:16px}
  .box{font-size:14px;line-height:1.5} .box b{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#889;margin-bottom:4px}
  table{width:100%;border-collapse:collapse;margin-top:24px;font-size:14px}
  th,td{padding:8px 6px;border-bottom:1px solid #e5e9f0;text-align:left} th{font-size:12px;text-transform:uppercase;color:#889}
  td.r,th.r{text-align:right} .total{margin-top:12px;text-align:right;font-size:18px;font-weight:700}
  .pay{display:flex;gap:24px;align-items:center;margin-top:24px;flex-wrap:wrap;border-top:1px solid #e5e9f0;padding-top:16px}
  .btn{display:inline-block;margin:20px 0;padding:10px 18px;background:#1976FF;color:#fff;border:0;border-radius:8px;font-weight:600;cursor:pointer}
  @media print{.btn{display:none}}
</style></head><body>
  <button class="btn" onclick="window.print()">Tisk / uložit jako PDF</button>
  <h1>Faktura ${num}</h1>
  <p class="muted">Datum vystavení: ${fmt(today)} · Datum splatnosti: ${fmt(due)}</p>
  <div class="top">
    <div class="box"><b>Dodavatel</b>${escapeHtml(s.name)}<br>${escapeHtml(s.address)}<br>${escapeHtml(s.city)}<br>${s.ico ? "IČO: " + escapeHtml(s.ico) + "<br>" : ""}${s.dic ? "DIČ: " + escapeHtml(s.dic) + "<br>" : ""}${s.email ? escapeHtml(s.email) : ""}</div>
    <div class="box"><b>Odběratel</b>${escapeHtml(clientName)}</div>
  </div>
  <table><thead><tr><th>Datum</th><th>Položka</th><th class="r">Cena</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="total">Celkem: ${total.toLocaleString("cs-CZ")} Kč</p>
  ${dphNote}
  <div class="pay">
    ${qrImg ? `<img src="${qrImg}" alt="QR platba" width="160" height="160">` : ""}
    <div class="box"><b>Platba převodem</b>${s.accountDisplay ? "Účet: " + escapeHtml(s.accountDisplay) + "<br>" : ""}${s.iban ? "IBAN: " + escapeHtml(s.iban) + "<br>" : ""}Variabilní symbol: ${escapeHtml(num.replace(/\D/g, ""))}<br>Částka: ${total.toLocaleString("cs-CZ")} Kč</div>
  </div>
</body></html>`;
    const w = window.open("", "_blank");
    if (!w) { setError("Prohlížeč zablokoval nové okno – povol vyskakovací okna a zkus znovu."); return; }
    w.document.write(html);
    w.document.close();
  }

  async function genGift() {
    setError(null);
    const { data, error } = await supabase.rpc("create_gift_code", { p_tier: giftTier, p_months: giftMonths, p_log_income: giftPaid });
    if (error) { setError("Vygenerování kódu selhalo (spustil jsi gift_codes.sql?): " + error.message); return; }
    setLastGift(String(data));
    supabase.rpc("list_gift_codes").then(({ data: d }) => { if (d) setGiftCodes(d as GiftCode[]); });
    supabase.from("finance_entries").select("*").order("at", { ascending: false }).then(({ data: d }) => { if (d) setFinEntries(d as FinEntry[]); });
  }

  // ── Akce ──
  async function addEvent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { error } = await supabase.from("events").insert({
      date: evDate,
      title: evTitle,
      kind: evKind || "Akce",
      time: evTime || null,
      location: evLocation || null,
      description: evDesc || null,
      price_kc: evPrice === "" ? null : Number(evPrice),
    });
    if (error) { setError("Akci se nepodařilo uložit: " + error.message); return; }
    setEvDate(""); setEvTitle(""); setEvKind("Workshop"); setEvTime("");
    setEvLocation(""); setEvDesc(""); setEvPrice("");
    loadData();
  }
  async function deleteEvent(id: string) {
    setError(null);
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) { setError("Smazání akce selhalo: " + error.message); return; }
    setEvents((prev) => prev.filter((x) => x.id !== id));
  }
  // Vytvoření akce přímo z kalendáře (klik na den → bublina)
  async function addEventFromCalendar(date: string, time: string, endTime: string, title: string, kind: string, color: string, location: string, priceKc: number | null) {
    setError(null);
    const { error } = await supabase.from("events").insert({
      date, title, kind: kind || "Akce", time: time || null, end_time: endTime || null,
      location: location || null, description: null, price_kc: priceKc, color: color || null,
    });
    if (error) { setError("Akci se nepodařilo uložit (spustil jsi events_color.sql?): " + error.message); return; }
    const { data } = await supabase.from("events").select("*").order("date");
    if (data) setEvents(data as EventRow[]);
  }

  // ── Výjimky pro konkrétní datum ──
  async function addOverride(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { error } = await supabase
      .from("availability_overrides")
      .upsert({ date: ovDate, time: ovTime, status: ovStatus }, { onConflict: "date,time" });
    if (error) { setError("Výjimku se nepodařilo uložit: " + error.message); return; }
    setOvDate("");
    loadData();
  }
  async function deleteOverride(id: string) {
    setError(null);
    const { error } = await supabase.from("availability_overrides").delete().eq("id", id);
    if (error) { setError("Smazání výjimky selhalo: " + error.message); return; }
    setOverrides((prev) => prev.filter((x) => x.id !== id));
  }

  // ── Výjimky z měsíčního kalendáře (klik na hodinu konkrétního dne) ──
  async function setOverrideAt(date: string, time: string, status: "free" | "booked") {
    setError(null);
    const { error } = await supabase
      .from("availability_overrides")
      .upsert({ date, time, status }, { onConflict: "date,time" });
    if (error) { setError("Uložení výjimky selhalo: " + error.message); return; }
    await loadData();
  }
  async function resetOverrideAt(date: string, time: string) {
    setError(null);
    const { error } = await supabase
      .from("availability_overrides")
      .delete()
      .eq("date", date)
      .eq("time", time);
    if (error) { setError("Smazání výjimky selhalo: " + error.message); return; }
    await loadData();
  }

  // ── Vlastní lekce (plánovač) ──
  async function addLesson(date: string, time: string, clientName: string, note: string, priceKc: number | null, serviceKey?: string | null): Promise<boolean> {
    setError(null);
    const { error } = await supabase
      .from("lesson_plans")
      .insert({ date, time, client_name: clientName, note: note || null, price_kc: priceKc, service_key: serviceKey || "fitness" });
    if (error) { setError("Lekci se nepodařilo uložit (spustil jsi planner.sql?): " + error.message); return false; }
    const { data } = await supabase.from("lesson_plans").select("*").order("date").order("time");
    if (data) setLessons(data as LessonRow[]);
    return true;
  }
  async function deleteLesson(id: string) {
    setError(null);
    const { error } = await supabase.from("lesson_plans").delete().eq("id", id);
    if (error) { setError("Smazání lekce selhalo: " + error.message); return; }
    setLessons((prev) => prev.filter((x) => x.id !== id));
  }
  // Zrušit jednorázovou/přesunutou lekci – označí (nemaže), ať je dohledatelné kdo/kdy.
  //   včas = NEplatí se (cancel_state 'cancelled'), pozdě = PLATÍ (propadlá, 'late').
  async function setLessonCancelState(id: string, state: "cancelled" | "late" | null) {
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    const patch = { cancel_state: state, cancelled_by: state ? (user?.id ?? null) : null };
    const { error } = await supabase.from("lesson_plans").update(patch).eq("id", id);
    if (error) { setError("Změna stavu lekce selhala (spustil jsi lesson_cancel_state.sql?): " + error.message); return; }
    setLessons((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }
  const cancelLesson = (id: string) => setLessonCancelState(id, "cancelled");
  const lateExcuseLesson = (id: string) => setLessonCancelState(id, "late");
  const restoreLesson = (id: string) => setLessonCancelState(id, null);
  // Přesun jednorázové/přesunuté lekce lektorem – jen přepíše datum a čas (admin má volnou ruku).
  async function moveLesson(id: string, newDate: string, newTime: string) {
    setError(null);
    const { error } = await supabase.from("lesson_plans").update({ date: newDate, time: newTime }).eq("id", id);
    if (error) { setError("Přesun lekce selhal: " + error.message); return; }
    setLessons((prev) => prev.map((x) => (x.id === id ? { ...x, date: newDate, time: newTime } : x)));
  }

  // ── Kartotéka klientů ──
  async function addClient() {
    if (!newClientName.trim()) { setError("Zadej jméno klienta."); return; }
    setError(null);
    const { error } = await supabase.from("clients").insert({
      name: newClientName.trim(),
      email: newClientEmail.trim() ? newClientEmail.trim().toLowerCase() : null,
    });
    if (error) { setError("Uložení klienta selhalo (spustil jsi clients.sql?): " + error.message); return; }
    setNewClientName(""); setNewClientEmail("");
    const { data } = await supabase.from("clients").select("id, name, email, note, bill_group, tone, oslic").order("name");
    if (data) setClients(data as ClientRow[]);
  }
  async function deleteClient(id: string) {
    const c = clients.find((x) => x.id === id);
    const hasRec = !!c && recurring.some((r) => r.client_name === c.name);
    if (hasRec && !window.confirm(`Smazat klienta „${c!.name}" i jeho pravidelné lekce? Zmizí všechny jeho budoucí termíny.`)) return;
    setError(null);
    if (c) {
      // Toleruj rozdíly ve velikosti písmen / mezerách – maž podle id nalezených lekcí
      const target = c.name.trim().toLowerCase();
      const ids = recurring.filter((r) => (r.client_name ?? "").trim().toLowerCase() === target).map((r) => r.id);
      if (ids.length) {
        const { error: e1 } = await supabase.from("recurring_lessons").delete().in("id", ids);
        if (e1) { setError("Smazání pravidelných lekcí selhalo: " + e1.message); return; }
      }
    }
    const { error } = await supabase.from("clients").delete().eq("id", id);
    if (error) { setError("Smazání klienta selhalo: " + error.message); return; }
    // Autoritativní přenačtení z DB (ať rozvrh odpovídá realitě)
    const [cl, rc] = await Promise.all([
      supabase.from("clients").select("id, name, email, note, bill_group, tone, oslic").order("name"),
      supabase.from("recurring_lessons").select("*").order("weekday").order("time"),
    ]);
    if (cl.data) setClients(cl.data as ClientRow[]);
    if (rc.data) setRecurring(rc.data as RecurringRow[]);
  }
  // Fakturační skupina (rodina) – stejný název u dvou klientů = jedna společná faktura
  async function updateClientGroup(id: string, group: string) {
    const val = group.trim() || null;
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, bill_group: val } : c)));
    const { error } = await supabase.from("clients").update({ bill_group: val }).eq("id", id);
    if (error) setError("Uložení skupiny selhalo (spustil jsi client_billing_group.sql?): " + error.message);
  }

  // ── Osobní videa klienta (nahrávání z mobilu rovnou do Cloudflare Stream) ──
  async function uploadClientVideo(client: ClientRow, file: File, title: string) {
    try {
      setVidUploading(client.id);
      // 1) jednorázový nahrávací odkaz do Streamu (admin ověří server)
      const r1 = await fetch("/api/admin/client-video", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const j1 = await r1.json().catch(() => ({}));
      if (!r1.ok) throw new Error(j1?.error === "cf_not_configured"
        ? "Cloudflare zatím není nastavený — doplň CF_STREAM_ACCOUNT_ID a CF_STREAM_API_TOKEN ve Vercelu."
        : "Nepodařilo se připravit nahrávání.");
      // 2) nahraj soubor PŘÍMO do Cloudflare (neteče přes náš server → bez limitu velikosti)
      const fd = new FormData(); fd.append("file", file);
      const r2 = await fetch(j1.uploadURL, { method: "POST", body: fd });
      if (!r2.ok) throw new Error("Nahrávání do Cloudflare selhalo.");
      // 3) ulož video ke klientovi
      const r3 = await fetch("/api/admin/client-video", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: client.id, cf_uid: j1.uid, title }),
      });
      if (!r3.ok) throw new Error("Uložení videa se nepovedlo.");
      window.alert(`Video pro ${client.name} nahráno ✅ (zpracování v Cloudflare chvilku trvá)`);
    } catch (e) {
      window.alert((e as Error).message || "Chyba při nahrávání videa.");
    } finally {
      setVidUploading(null);
    }
  }
  function pickClientVideo(client: ClientRow) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const title = window.prompt(`Název videa pro ${client.name} (nepovinné):`, "") ?? "";
      await uploadClientVideo(client, file, title);
    };
    input.click();
  }

  // ── QR pozvánka pro klienta (propojí účet s kartou + VIP napořád) ──
  async function makeInvite(client: ClientRow) {
    try {
      setInviteBusy(client.id);
      const { data, error } = await supabase.rpc("create_client_invite", { p_client_id: client.id });
      if (error || !data) throw new Error(error?.message || "Pozvánku se nepodařilo vytvořit (spustil jsi client_invites.sql?).");
      const url = `${window.location.origin}/pozvanka/${data}`;
      let qr = "";
      try { qr = await QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: "#062A6B", light: "#ffffff" } }); } catch { /* QR nepovinné */ }
      setInviteCopied(false);
      setInvite({ name: client.name, url, qr });
    } catch (e) {
      window.alert((e as Error).message || "Chyba při vytváření pozvánky.");
    } finally {
      setInviteBusy(null);
    }
  }

  // ── Stálí klienti (opakované lekce) ──
  async function addRecurring() {
    if (!recClient.trim()) { setError("Vyber klienta z kartotéky."); return; }
    setError(null);
    const priceKc = recPrice.trim() === "" ? null : Number(recPrice);
    // Když má klient v kartotéce e-mail a účet, propoj → může se pak sám omluvit.
    const roster = clients.find((c) => c.name === recClient);
    let clientId: string | null = null;
    if (roster?.email) {
      const { data: prof } = await supabase.from("profiles").select("id").eq("email", roster.email).maybeSingle();
      if (prof) clientId = prof.id as string;
    }
    const { error } = await supabase.from("recurring_lessons").insert({
      client_name: recClient,
      client_id: clientId,
      weekday: Number(recWeekday),
      time: recTime,
      price_kc: Number.isFinite(priceKc as number) ? priceKc : null,
      // Pravidelná lekce platí až OD dne přidání (ne zpětně do minulosti). Dřívější termíny lze doladit v úpravě („od").
      since: new Date().toLocaleDateString("sv-SE"),
    });
    if (error) { setError("Uložení selhalo (spustil jsi recurring.sql?): " + error.message); return; }
    // Klienta necháme vybraného, ať můžeš rovnou přidat další hodinu v týdnu (jiný den/čas).
    const { data } = await supabase.from("recurring_lessons").select("*").order("weekday").order("time");
    if (data) setRecurring(data as RecurringRow[]);
  }
  async function deleteRecurring(id: string) {
    setError(null);
    const { error } = await supabase.from("recurring_lessons").delete().eq("id", id);
    if (error) { setError("Smazání selhalo: " + error.message); return; }
    setRecurring((prev) => prev.filter((x) => x.id !== id));
  }
  // Úprava pravidelné lekce (den / čas / cena / klient)
  async function updateRecurring(id: string, patch: { client_name?: string; weekday?: number; time?: string; price_kc?: number | null; since?: string | null; until?: string | null }) {
    setError(null);
    const { error } = await supabase.from("recurring_lessons").update(patch).eq("id", id);
    if (error) { setError("Úprava lekce selhala: " + error.message); return; }
    const { data } = await supabase.from("recurring_lessons").select("*").order("weekday").order("time");
    if (data) setRecurring(data as RecurringRow[]);
  }
  // ── Volno / zavřeno (prázdniny) ──
  async function addBreak() {
    const a = brkFrom, b = brkTo || brkFrom;
    if (!a) { setError("Vyplň datum od."); return; }
    const start = a <= b ? a : b, end = a <= b ? b : a; // pořadí ošetříme za tebe
    const { data, error } = await supabase.from("recurring_breaks").insert({ start_date: start, end_date: end, label: brkLabel.trim() || null }).select("*").single();
    if (error) { setError("Přidání volna selhalo (spustil jsi recurring_breaks.sql?): " + error.message); return; }
    if (data) setBreaks((prev) => [...prev, data as RecurringBreak].sort((x, y) => x.start_date.localeCompare(y.start_date)));
    setBrkFrom(""); setBrkTo(""); setBrkLabel("");
  }
  async function deleteBreak(id: string) {
    const { error } = await supabase.from("recurring_breaks").delete().eq("id", id);
    if (error) { setError("Smazání volna selhalo: " + error.message); return; }
    setBreaks((prev) => prev.filter((b) => b.id !== id));
  }
  // Zaplaceno – přepnutí úhrady u konkrétní položky (ref)
  async function togglePaid(ref: string, paid: boolean) {
    setError(null);
    if (paid) {
      const { error } = await supabase.from("lesson_payments").upsert({ ref }, { onConflict: "ref" });
      if (error) { setError("Uložení úhrady selhalo (spustil jsi lesson_payments.sql?): " + error.message); return; }
      setPaidRefs((prev) => new Set(prev).add(ref));
    } else {
      const { error } = await supabase.from("lesson_payments").delete().eq("ref", ref);
      if (error) { setError("Uložení úhrady selhalo: " + error.message); return; }
      setPaidRefs((prev) => { const n = new Set(prev); n.delete(ref); return n; });
    }
  }
  // Mimořádná položka na faktuře (extra k člověku a měsíci)
  async function addExtra(month: string) {
    const client = exClient.trim(), label = exLabel.trim();
    if (!client || !label) { setError("Vyplň komu a název položky."); return; }
    const amt = exAmount.trim() === "" ? 0 : Number(exAmount);
    setError(null);
    const { data, error } = await supabase.from("invoice_extras").insert({ month, client, label, amount_kc: Number.isFinite(amt) ? amt : 0 }).select("id, month, client, label, amount_kc").single();
    if (error) { setError("Přidání položky selhalo (spustil jsi invoice_extras.sql?): " + error.message); return; }
    if (data) setExtras((prev) => [...prev, data as { id: string; month: string; client: string; label: string; amount_kc: number }]);
    setExLabel(""); setExAmount("");
  }
  async function delExtra(id: string) {
    setError(null);
    const { error } = await supabase.from("invoice_extras").delete().eq("id", id);
    if (error) { setError("Smazání položky selhalo: " + error.message); return; }
    setExtras((prev) => prev.filter((e) => e.id !== id));
  }
  // Fakturační rodina: jméno → fakturovat pod (prázdné = sám za sebe)
  async function saveBillTo(name: string, billTo: string) {
    setError(null);
    const to = billTo.trim();
    if (!to || to === name) {
      const { error } = await supabase.from("billing_map").delete().eq("name", name);
      if (error) { setError("Uložení selhalo (spustil jsi billing_map.sql?): " + error.message); return; }
      setBillingMap((prev) => prev.filter((b) => b.name !== name));
      return;
    }
    const { error } = await supabase.from("billing_map").upsert({ name, bill_to: to }, { onConflict: "name" });
    if (error) { setError("Uložení selhalo (spustil jsi billing_map.sql?): " + error.message); return; }
    setBillingMap((prev) => [...prev.filter((b) => b.name !== name), { name, bill_to: to }]);
  }
  // ── Fakturace ──────────────────────────────────────────────────────────────
  // Fakturační údaje plátce (e-mail, adresa, IČO, DIČ, jméno na fakturu)
  async function saveBillProfile(name: string, patch: Partial<{ bill_name: string; address: string; ico: string; dic: string; email: string }>) {
    setError(null);
    const prev = billProfiles.find((p) => p.name === name);
    const next = {
      name,
      bill_name: (patch.bill_name ?? prev?.bill_name ?? "") || null,
      address: (patch.address ?? prev?.address ?? "") || null,
      ico: (patch.ico ?? prev?.ico ?? "") || null,
      dic: (patch.dic ?? prev?.dic ?? "") || null,
      email: (patch.email ?? prev?.email ?? "") || null,
      // pevný plátce + popis necháváme, jak jsou
      monthly_fixed: prev?.monthly_fixed ?? false,
      fixed_label: prev?.fixed_label ?? null,
    };
    const { error } = await supabase.from("billing_profiles").upsert(next, { onConflict: "name" });
    if (error) { setError("Uložení údajů plátce selhalo (spustil jsi invoicing.sql?): " + error.message); return; }
    setBillProfiles((list) => [...list.filter((p) => p.name !== name), next].sort((a, b) => a.name.localeCompare(b.name, "cs")));
  }
  // Pevná měsíční faktura (Jiří): zadaná částka se uloží jako položka (invoice_extras) na daný měsíc.
  async function setFixedAmount(payer: string, label: string, amountRaw: string) {
    setError(null);
    const amt = amountRaw.trim() === "" ? 0 : Number(amountRaw);
    const existing = extras.find((e) => e.month === invMonth && e.client === payer);
    if (!amt || amt <= 0) {
      if (existing) {
        const { error } = await supabase.from("invoice_extras").delete().eq("id", existing.id);
        if (error) { setError("Smazání částky selhalo: " + error.message); return; }
        setExtras((prev) => prev.filter((e) => e.id !== existing.id));
      }
      return;
    }
    if (existing) {
      const { error } = await supabase.from("invoice_extras").update({ amount_kc: amt, label }).eq("id", existing.id);
      if (error) { setError("Uložení částky selhalo: " + error.message); return; }
      setExtras((prev) => prev.map((e) => (e.id === existing.id ? { ...e, amount_kc: amt, label } : e)));
    } else {
      const { data, error } = await supabase.from("invoice_extras").insert({ month: invMonth, client: payer, label, amount_kc: amt }).select("id, month, client, label, amount_kc").single();
      if (error) { setError("Uložení částky selhalo (spustil jsi invoice_extras.sql?): " + error.message); return; }
      if (data) setExtras((prev) => [...prev, data as { id: string; month: string; client: string; label: string; amount_kc: number }]);
    }
  }
  // Vyřadit / zařadit plátce z fakturace daného měsíce (nebyl / nefakturovat)
  async function toggleSkip(month: string, payer: string, skip: boolean) {
    setError(null);
    if (skip) {
      const { error } = await supabase.from("invoice_skip").upsert({ month, payer_name: payer }, { onConflict: "month,payer_name" });
      if (error) { setError("Vyřazení selhalo (spustil jsi invoicing_v2.sql?): " + error.message); return; }
      setInvoiceSkip((prev) => [...prev.filter((s) => !(s.month === month && s.payer_name === payer)), { month, payer_name: payer }]);
    } else {
      const { error } = await supabase.from("invoice_skip").delete().eq("month", month).eq("payer_name", payer);
      if (error) { setError("Zařazení selhalo: " + error.message); return; }
      setInvoiceSkip((prev) => prev.filter((s) => !(s.month === month && s.payer_name === payer)));
    }
  }
  // Úvodní věta na faktuře ({mesic} = název měsíce). Uloží se do nastavení.
  async function saveIntroNote(text: string) {
    setError(null);
    const v = text.trim();
    const { error } = await supabase.from("invoice_config").update({ intro_note: v }).eq("id", 1);
    if (error) { setError("Uložení úvodní věty selhalo (spustil jsi invoicing.sql?): " + error.message); return; }
    setInvCfg((c) => (c ? { ...c, intro_note: v } : c));
  }
  // Ceník: přidání nové služby / produktu (např. Workshop)
  async function addService() {
    setError(null);
    const label = newSvcLabel.trim();
    if (!label) { setError("Zadej název služby."); return; }
    const base = (label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28)) || "sluzba";
    const existing = new Set(serviceCatalog.map((s) => s.key));
    let key = base, n = 1;
    while (existing.has(key)) key = `${base}_${n++}`;
    const position = serviceCatalog.reduce((m, s) => Math.max(m, s.position), 0) + 1;
    const row: ServiceCatalog = {
      key, label, unit: "", intro_term: newSvcTerm.trim() || null,
      price: newSvcPrice.trim() === "" ? 0 : Number(newSvcPrice),
      bill_mode: "per_lesson", active: true, position,
    };
    const { error } = await supabase.from("service_catalog").insert(row);
    if (error) { setError("Přidání služby selhalo (spustil jsi service_pricing.sql?): " + error.message); return; }
    setServiceCatalog((list) => [...list, row]);
    setNewSvcLabel(""); setNewSvcTerm(""); setNewSvcPrice("");
  }
  // Ceník: úprava služby (cena, název, jednotka, výraz do věty, účtování, aktivní)
  async function saveCatalogField(key: string, patch: Partial<Omit<ServiceCatalog, "key" | "position">>) {
    setError(null);
    const { error } = await supabase.from("service_catalog").update(patch).eq("key", key);
    if (error) { setError("Uložení ceníku selhalo (spustil jsi service_pricing.sql?): " + error.message); return; }
    setServiceCatalog((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  }
  // Individuální cena klienta pro službu (prázdné = smazat → platí ceník)
  async function setClientPrice(client: string, service: string, price: number | null) {
    setError(null);
    if (price == null) {
      const { error } = await supabase.from("client_service_price").delete().eq("client_name", client).eq("service_key", service);
      if (error) { setError("Uložení ceny selhalo: " + error.message); return; }
      setClientPrices((list) => list.filter((p) => !(p.client_name === client && p.service_key === service)));
      return;
    }
    const { error } = await supabase.from("client_service_price").upsert({ client_name: client, service_key: service, price }, { onConflict: "client_name,service_key" });
    if (error) { setError("Uložení ceny selhalo (spustil jsi service_pricing.sql?): " + error.message); return; }
    setClientPrices((list) => [...list.filter((p) => !(p.client_name === client && p.service_key === service)), { client_name: client, service_key: service, price }]);
  }
  // Změna ceníkové ceny od data (service_price_history)
  async function addPriceChange(service: string, fromDate: string, price: number) {
    setError(null);
    if (!fromDate || !Number.isFinite(price)) { setError("Vyplň datum i cenu změny."); return; }
    const { error } = await supabase.from("service_price_history").upsert({ service_key: service, from_date: fromDate, price }, { onConflict: "service_key,from_date" });
    if (error) { setError("Uložení změny ceny selhalo (spustil jsi service_price_history.sql?): " + error.message); return; }
    setPriceHistory((list) => [...list.filter((p) => !(p.service_key === service && p.from_date === fromDate)), { service_key: service, from_date: fromDate, price }]);
  }
  async function delPriceChange(service: string, fromDate: string) {
    setError(null);
    const { error } = await supabase.from("service_price_history").delete().eq("service_key", service).eq("from_date", fromDate);
    if (error) { setError("Smazání změny ceny selhalo: " + error.message); return; }
    setPriceHistory((list) => list.filter((p) => !(p.service_key === service && p.from_date === fromDate)));
  }

  // ── Cenové úrovně individuální lekce ────────────────────────────────────────
  // Úroveň klienta = jakou značku (service_key) nesou jeho PRAVIDELNÉ individuální lekce.
  function isIndividualKey(key: string | null | undefined) {
    return IND_LEVELS.some((l) => l.key === (key || "fitness"));
  }
  // Zařadí klienta do úrovně OD 1. 1. 2027 – datumovým zlomem, aby se minulé měsíce NEHNULY.
  //  • lekce, která už začíná v lednu 2027+  → jen přeznačíme službu
  //  • lekce přes přelom roku              → starou ukončíme k 31. 12. 2026 (prosinec zůstává
  //                                           na původní ceně), novou založíme od 1. 1. 2027 v dané úrovni
  async function setClientLevel(clientName: string, levelKey: string) {
    setError(null);
    // Jen lekce, které pokrývají leden 2027+ (aktivní, neukončené dřív).
    const rows = recurring.filter((r) =>
      r.client_name === clientName && r.active && isIndividualKey(r.service_key) &&
      (!r.until || r.until >= LEVEL_ROLLOVER)
    );
    if (rows.length === 0) return;
    const toRetag: string[] = [];        // už lednové → jen změnit úroveň
    const toSplit: RecurringRow[] = [];  // přes přelom → rozdělit
    for (const r of rows) {
      if ((r.service_key || "fitness") === levelKey) continue; // už je ve správné úrovni
      if ((r.since || "") >= LEVEL_ROLLOVER) toRetag.push(r.id);
      else toSplit.push(r);
    }
    if (toRetag.length) {
      const { error } = await supabase.from("recurring_lessons").update({ service_key: levelKey }).in("id", toRetag);
      if (error) { setError("Přeřazení úrovně selhalo: " + error.message); return; }
    }
    for (const r of toSplit) {
      const { error: e1 } = await supabase.from("recurring_lessons").update({ until: LEVEL_PREV_END }).eq("id", r.id);
      if (e1) { setError("Ukončení staré lekce selhalo: " + e1.message); return; }
      const { error: e2 } = await supabase.from("recurring_lessons").insert({
        client_name: r.client_name,
        client_id: (r as { client_id?: string | null }).client_id ?? null,
        weekday: r.weekday,
        time: r.time,
        price_kc: null,           // cena se řídí ceníkem úrovně (od 1. 1. 2027)
        note: r.note ?? null,
        service_key: levelKey,
        since: LEVEL_ROLLOVER,
        until: r.until ?? null,
        active: true,
      });
      if (e2) { setError("Založení lednové lekce selhalo: " + e2.message); return; }
    }
    const { data } = await supabase.from("recurring_lessons").select("*").order("weekday").order("time");
    if (data) setRecurring(data as RecurringRow[]);
  }
  // Předvyplnění úrovní podle doporučení (kruháč jmenovitě, zbytek stálý, Anička vynechaná).
  async function prefillLevels() {
    const KRUHAC = ["holcová", "tajtlová", "krčová", "nováková", "palleta"];
    const indClients = Array.from(new Set(
      recurring.filter((r) => isIndividualKey(r.service_key) && r.client_name?.trim()).map((r) => r.client_name)
    ));
    const norm = (s: string) => s.toLowerCase();
    const toKruhac = indClients.filter((n) => KRUHAC.some((k) => norm(n).includes(k)));
    const skipAnicka = indClients.filter((n) => norm(n).includes("anič") || norm(n).includes("anic"));
    const toStaly = indClients.filter((n) => !toKruhac.includes(n) && !skipAnicka.includes(n));
    const msg =
      `Předvyplnit úrovně individuálů?\n\n` +
      `• STÁLÝ (1200): ${toStaly.length ? toStaly.join(", ") : "nikdo"}\n\n` +
      `• STÁLÝ + KRUHÁČ (1000): ${toKruhac.length ? toKruhac.join(", ") : "nikdo"}\n\n` +
      (skipAnicka.length ? `Vynechávám (nastav zvlášť): ${skipAnicka.join(", ")}\n\n` : "") +
      `Ceny naskočí samy od 1. 1. 2027. Pokračovat?`;
    if (!window.confirm(msg)) return;
    for (const n of toKruhac) await setClientLevel(n, "ind_kruhac");
    for (const n of toStaly) await setClientLevel(n, "ind_staly");
  }
  // Vygenerování faktur za měsíc – pro každého plátce (skupinu), který ještě fakturu nemá
  async function generateInvoices(month: string, groups: { payer: string; lines: { date: string; what: string; amount: number }[]; total: number; intro?: string }[]) {
    if (invBusy) return;
    setError(null); setInvBusy(true);
    try {
      // Stornované faktury NEblokují nové vystavení (plátce se smí vyfakturovat znovu).
      const existing = new Set(invoices.filter((i) => i.month === month && i.status !== "storno").map((i) => i.payer_name));
      const dueDays = invCfg?.due_days ?? 7;
      const issued = new Date().toLocaleDateString("sv-SE");
      const dd = new Date(); dd.setDate(dd.getDate() + dueDays);
      const dueDate = dd.toLocaleDateString("sv-SE");
      const created: InvoiceRow[] = [];
      for (const g of groups) {
        if (g.total <= 0 || existing.has(g.payer)) continue;
        const { data: num, error: nErr } = await supabase.rpc("next_invoice_number");
        if (nErr || num == null) { setError("Nepodařilo se získat číslo faktury (spustil jsi invoicing.sql?): " + (nErr?.message ?? "")); break; }
        const number = Number(num);
        const token = (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).replace(/-/g, "") + Math.random().toString(36).slice(2, 8);
        const prof = billProfiles.find((p) => p.name === g.payer);
        const row = {
          number, token, payer_name: g.payer,
          bill_name: prof?.bill_name || null, address: prof?.address || null, ico: prof?.ico || null, dic: prof?.dic || null,
          email: prof?.email || null, month,
          issued_on: issued, due_on: dueDate, amount: g.total, vs: String(number),
          intro: g.intro || fillIntro(invCfg?.intro_note, month),
          lines: g.lines, status: "issued",
        };
        const { data: ins, error: iErr } = await supabase.from("invoices").insert(row).select("*").single();
        if (iErr) { setError("Uložení faktury selhalo: " + iErr.message); break; }
        if (ins) created.push(ins as InvoiceRow);
      }
      if (created.length) setInvoices((prev) => [...created, ...prev].sort((a, b) => b.number - a.number));
      const { data: cfg } = await supabase.from("invoice_config").select("due_days, next_number, intro_note").eq("id", 1).maybeSingle();
      if (cfg) setInvCfg(cfg as { due_days: number; next_number: number; intro_note: string | null });
    } finally { setInvBusy(false); }
  }
  // Smazání faktury (např. omyl před odesláním) – číslo se už nevrací do číselníku
  async function deleteInvoice(id: string) {
    setError(null);
    const { error } = await supabase.from("invoices").delete().eq("id", id);
    if (error) { setError("Smazání faktury selhalo: " + error.message); return; }
    setInvoices((prev) => prev.filter((i) => i.id !== id));
  }
  function invoiceEmailHtml(inv: InvoiceRow, kind: "invoice" | "reminder" = "invoice"): string {
    const spayd = buildSpayd({ iban: BUSINESS.iban, amountKc: inv.amount, vs: inv.vs, number: inv.number });
    const qr = qrUrl(spayd);
    const link = `https://pohybdoma.cz/faktura/${inv.token}`;
    const amt = inv.amount.toLocaleString("cs-CZ");
    const intro = inv.intro || "Dobrý den, fakturuji Vám tyto lekce:";
    const monthTitle = monthLabelCs(inv.month);
    const isReminder = kind === "reminder";
    const headLabel = isReminder ? "Připomenutí platby" : `Faktura za ${monthTitle}`;
    const introText = isReminder
      ? `Dobrý den, posílám přátelské připomenutí k faktuře č. ${inv.number} za ${monthTitle}, kterou jsem zatím neobdržel uhrazenou. Pokud jste platbu už odeslal(a), považujte prosím tento e-mail za bezpředmětný — a děkuji.`
      : intro;
    const reminderBanner = isReminder
      ? `<div style="margin:0 0 14px;border-radius:10px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:10px 14px;font-size:13px;font-weight:bold">⏳ Tato faktura zatím nebyla uhrazena. Prosím o doplacení — děkuji.</div>`
      : "";
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Helvetica,Arial,sans-serif";
    const itemRows = (inv.lines || []).map((l) =>
      `<tr>
        <td style="padding:7px 10px 7px 0;color:#94a3b8;white-space:nowrap;font-size:13px;border-bottom:1px solid #eef2f7">${l.date ? fmtCzDate(l.date) : ""}</td>
        <td style="padding:7px 10px 7px 0;color:#334155;font-size:14px;border-bottom:1px solid #eef2f7">${l.what}</td>
        <td style="padding:7px 0;text-align:right;white-space:nowrap;color:#0f172a;font-size:14px;border-bottom:1px solid #eef2f7">${l.amount.toLocaleString("cs-CZ")} Kč</td>
      </tr>`).join("");
    return `
<div style="background:#eef2f7;padding:24px 10px;font-family:${font}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;border-collapse:collapse">
    <tr><td style="background:#062A6B;height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0">&nbsp;</td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:28px 28px 20px;text-align:center;border-bottom:1px solid #eef2f7">
      <img src="https://pohybdoma.cz/LOGO.png" alt="POHYB DOMA" width="200" style="display:block;margin:0 auto 14px;width:200px;max-width:72%;height:auto">
      <div style="font-size:23px;font-weight:bold;color:#062A6B;letter-spacing:.3px">Mgr. Jan Schröffel</div>
      <div style="font-size:13px;color:#64748b;margin-top:3px">lektor pohybu · pohybdoma.cz</div>
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:24px 28px 2px">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;font-weight:bold">${headLabel}</div>
      <div style="font-size:26px;font-weight:bold;color:#062A6B;line-height:1;margin:4px 0 16px">č. ${inv.number}</div>
      ${reminderBanner}
      <p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.55">${introText}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 2px">
        ${itemRows}
        <tr>
          <td colspan="2" style="padding:13px 10px 0 0;text-align:right;font-weight:bold;color:#062A6B;font-size:15px">Celkem k úhradě</td>
          <td style="padding:13px 0 0;text-align:right;font-weight:bold;color:#062A6B;font-size:20px;white-space:nowrap">${amt} Kč</td>
        </tr>
      </table>
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:12px 28px 6px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border-radius:14px;border-collapse:separate">
        <tr><td style="padding:20px 18px 10px;text-align:center">
          <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#94a3b8;font-weight:bold;margin-bottom:12px">Platební údaje</div>
          <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;font-size:14px;text-align:left">
            <tr><td style="padding:3px 14px 3px 0;color:#64748b">Účet</td><td style="font-weight:bold;color:#0f172a">${BUSINESS.account}</td></tr>
            <tr><td style="padding:3px 14px 3px 0;color:#64748b">Variabilní symbol</td><td style="font-weight:bold;color:#0f172a">${inv.vs}</td></tr>
            <tr><td style="padding:3px 14px 3px 0;color:#64748b">Částka</td><td style="font-weight:bold;color:#0f172a">${amt} Kč</td></tr>
            <tr><td style="padding:3px 14px 3px 0;color:#64748b">Splatnost</td><td style="font-weight:bold;color:#0f172a">${fmtCzDate(inv.due_on)}</td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:4px 18px 20px;text-align:center">
          <img src="${qr}" alt="QR platba" width="150" height="150" style="display:block;margin:0 auto;width:150px;height:150px;border:1px solid #e2e8f0;border-radius:12px;background:#fff">
          <div style="font-size:12px;color:#64748b;margin-top:8px">Naskenuj QR v bankovní aplikaci —<br>částka i variabilní symbol se vyplní samy.</div>
        </td></tr>
      </table>
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:18px 28px 26px;text-align:center">
      <a href="${link}" style="display:inline-block;background:#1976FF;color:#ffffff;text-decoration:none;padding:13px 28px;border-radius:10px;font-weight:bold;font-size:15px">Zobrazit fakturu online</a>
    </td></tr>
    <tr><td bgcolor="#f8fafc" style="background:#f8fafc;border-radius:0 0 16px 16px;padding:20px 28px;text-align:center;color:#94a3b8;font-size:12px;line-height:1.7">
      <span style="color:#062A6B;font-weight:bold;font-size:13px">Honza — POHYB DOMA</span><br>
      ${BUSINESS.name} · ${BUSINESS.address} · IČO ${BUSINESS.ico}<br>
      ${BUSINESS.vatNote} · <a href="https://pohybdoma.cz" style="color:#1976FF;text-decoration:none">pohybdoma.cz</a>
    </td></tr>
  </table>
</div>`.trim();
  }
  // Rozeslání jedné faktury na e-mail plátce + označení „odesláno"
  async function sendInvoice(inv: InvoiceRow): Promise<boolean> {
    if (!inv.email) { setError(`Faktura ${inv.number}: chybí e-mail plátce „${inv.payer_name}".`); return false; }
    const { error: mErr } = await supabase.rpc("admin_send_email", {
      p_to: inv.email,
      p_subject: `Mgr. Jan Schröffel — Faktura za ${monthLabelCs(inv.month)} (č. ${inv.number})`,
      p_html: invoiceEmailHtml(inv),
      p_attach_url: `https://pohybdoma.cz/api/faktura-pdf/${inv.token}`,
      p_attach_name: `faktura-${inv.number}.pdf`,
      p_tag_value: String(inv.number),
    });
    if (mErr) { setError(`Odeslání faktury ${inv.number} selhalo: ` + mErr.message); return false; }
    const sentAt = new Date().toISOString();
    // Opětovné poslání nesmí shodit „zaplaceno" – paid necháme paid.
    const newStatus = inv.status === "paid" ? "paid" : "sent";
    const { error: uErr } = await supabase.from("invoices").update({ status: newStatus, sent_at: sentAt }).eq("id", inv.id);
    if (uErr) { setError(`Faktura ${inv.number} odeslána, ale nešlo označit jako odeslaná: ` + uErr.message); }
    setInvoices((prev) => prev.map((i) => (i.id === inv.id ? { ...i, status: newStatus, sent_at: sentAt } : i)));
    return true;
  }
  // Vlastní úvodní text konkrétní faktury (přepíše standardní znění jen u ní).
  async function updateInvoiceIntro(id: string, text: string) {
    setError(null);
    const { error } = await supabase.from("invoices").update({ intro: text }).eq("id", id);
    if (error) { setError("Úprava textu faktury selhala: " + error.message); return; }
    setInvoices((prev) => prev.map((i) => (i.id === id ? { ...i, intro: text } : i)));
    setEditIntroId(null);
  }
  // Ikonky stavu doručení faktury (napojeno na Resend webhooky).
  function deliveryBadges(inv: InvoiceRow) {
    if (!inv.sent_at && !inv.delivery_status && !inv.opened_at) return null;
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-xs">
        {inv.sent_at && (
          <span className="inline-flex items-center gap-1 text-gray-400" title={`Odesláno ${fmtCzDate(inv.sent_at.slice(0, 10))}`}><Send className="h-3.5 w-3.5" />odesláno</span>
        )}
        {inv.delivery_status === "delivered" && (
          <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold" title={inv.delivered_at ? `Doručeno ${fmtCzDate(inv.delivered_at.slice(0, 10))}` : "Doručeno"}><CheckCheck className="h-3.5 w-3.5" />doručeno</span>
        )}
        {inv.delivery_status === "bounced" && (
          <span className="inline-flex items-center gap-1 text-red-600 font-semibold" title="E-mail se odrazil – nedoručeno (zkontroluj adresu)"><MailWarning className="h-3.5 w-3.5" />odrazilo se</span>
        )}
        {inv.delivery_status === "complained" && (
          <span className="inline-flex items-center gap-1 text-amber-600 font-semibold" title="Příjemce označil jako spam"><MailWarning className="h-3.5 w-3.5" />spam</span>
        )}
        {inv.opened_at && (
          <span className="inline-flex items-center gap-1 text-blue-600 font-semibold" title={`Otevřeno ${fmtCzDate(inv.opened_at.slice(0, 10))}`}><Eye className="h-3.5 w-3.5" />otevřeno</span>
        )}
      </span>
    );
  }
  // Poslat fakturu znovu – vezme AKTUÁLNÍ e-mail z karty plátce (kdybys ho opravil po vygenerování).
  async function resendInvoice(inv: InvoiceRow) {
    // Vezme AKTUÁLNÍ údaje příjemce z karty plátce (e-mail, jméno, adresa, IČO, DIČ),
    // kdybys je po vygenerování opravil. Číslo, VS, částka, položky a datum zůstávají.
    const prof = billProfiles.find((p) => p.name === inv.payer_name);
    const patch: Partial<InvoiceRow> = {};
    const freshEmail = prof?.email?.trim() || "";
    if (freshEmail && freshEmail !== inv.email) patch.email = freshEmail;
    const freshName = prof?.bill_name?.trim() || null;
    if ((freshName ?? "") !== (inv.bill_name ?? "")) patch.bill_name = freshName;
    const freshAddr = prof?.address?.trim() || null;
    if ((freshAddr ?? "") !== (inv.address ?? "")) patch.address = freshAddr;
    const freshIco = prof?.ico?.trim() || null;
    if ((freshIco ?? "") !== (inv.ico ?? "")) patch.ico = freshIco;
    const freshDic = prof?.dic?.trim() || null;
    if ((freshDic ?? "") !== (inv.dic ?? "")) patch.dic = freshDic;
    let target = inv;
    if (Object.keys(patch).length) {
      const { error } = await supabase.from("invoices").update(patch).eq("id", inv.id);
      if (!error) { target = { ...inv, ...patch }; setInvoices((prev) => prev.map((i) => (i.id === inv.id ? { ...i, ...patch } : i))); }
    }
    if (!target.email) { setError(`Faktura #${inv.number}: chybí e-mail – doplň ho v kartě plátce a zkus znovu.`); return; }
    const who = target.bill_name || target.payer_name;
    if (!confirm(`Poslat fakturu #${inv.number} znovu na ${who} (${target.email})?`)) return;
    const ok = await sendInvoice(target);
    if (ok) setError(`✅ Faktura #${inv.number} znovu odeslána na ${who} (${target.email}).`);
  }
  // Poslat upomínku – jen u nezaplacené odeslané faktury. Stejný design, jemné připomenutí. Nemění stav.
  async function sendReminder(inv: InvoiceRow) {
    if (!inv.email) { setError(`Faktura #${inv.number}: chybí e-mail.`); return; }
    if (!confirm(`Poslat upomínku k faktuře #${inv.number} na ${inv.email}?`)) return;
    const { error: mErr } = await supabase.rpc("admin_send_email", {
      p_to: inv.email,
      p_subject: `Připomenutí platby — Faktura č. ${inv.number} (${monthLabelCs(inv.month)})`,
      p_html: invoiceEmailHtml(inv, "reminder"),
      p_attach_url: `https://pohybdoma.cz/api/faktura-pdf/${inv.token}`,
      p_attach_name: `faktura-${inv.number}.pdf`,
      p_tag_value: String(inv.number),
    });
    if (mErr) { setError(`Odeslání upomínky k #${inv.number} selhalo: ` + mErr.message); return; }
    setError(`✅ Upomínka k faktuře #${inv.number} odeslána na ${inv.email}.`);
  }
  // ── Storno faktury ──────────────────────────────────────────────────────────
  // Otevře potvrzovací okno s náhodným kódem (ochrana proti omylu).
  function openStorno(inv: InvoiceRow) {
    const ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = Array.from({ length: 5 }, () => ch[Math.floor(Math.random() * ch.length)]).join("");
    setInvStornoCode(code); setInvStornoTyped(""); setStornoInv(inv);
  }
  // E-mail klientovi: faktura byla stornována, neplatit.
  function stornoEmailHtml(inv: InvoiceRow): string {
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Helvetica,Arial,sans-serif";
    const monthTitle = monthLabelCs(inv.month);
    return `
<div style="background:#eef2f7;padding:24px 10px;font-family:${font}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;border-collapse:collapse">
    <tr><td style="background:#062A6B;height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0">&nbsp;</td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:28px 28px 20px;text-align:center;border-bottom:1px solid #eef2f7">
      <img src="https://pohybdoma.cz/LOGO.png" alt="POHYB DOMA" width="200" style="display:block;margin:0 auto 14px;width:200px;max-width:72%;height:auto">
      <div style="font-size:23px;font-weight:bold;color:#062A6B;letter-spacing:.3px">Mgr. Jan Schröffel</div>
      <div style="font-size:13px;color:#64748b;margin-top:3px">lektor pohybu · pohybdoma.cz</div>
    </td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:24px 28px 10px">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;font-weight:bold">Storno faktury</div>
      <div style="font-size:26px;font-weight:bold;color:#062A6B;line-height:1;margin:4px 0 16px">č. ${inv.number}</div>
      <div style="margin:0 0 6px;border-radius:10px;background:#f1f5f9;border:1px solid #e2e8f0;color:#334155;padding:12px 14px;font-size:14px;line-height:1.55">
        Dobrý den, tímto Vás informuji, že <strong>faktura č. ${inv.number}</strong> za ${monthTitle} byla <strong>stornována</strong> a je neplatná. <strong>Prosím neplaťte ji.</strong> Pokud je potřeba, zašlu Vám opravenou fakturu zvlášť. Děkuji za pochopení.
      </div>
    </td></tr>
    <tr><td bgcolor="#f8fafc" style="background:#f8fafc;border-radius:0 0 16px 16px;padding:20px 28px;text-align:center;color:#94a3b8;font-size:12px;line-height:1.7">
      <span style="color:#062A6B;font-weight:bold;font-size:13px">Honza — POHYB DOMA</span><br>
      ${BUSINESS.name} · ${BUSINESS.address} · IČO ${BUSINESS.ico}<br>
      ${BUSINESS.vatNote} · <a href="https://pohybdoma.cz" style="color:#1976FF;text-decoration:none">pohybdoma.cz</a>
    </td></tr>
  </table>
</div>`.trim();
  }
  // Provede storno: označí fakturu, (nejde zpět) + pošle klientovi oznámení.
  async function confirmInvStorno() {
    const inv = stornoInv;
    if (!inv) return;
    if (invStornoTyped.trim().toUpperCase() !== invStornoCode) { setError("Kód nesouhlasí – přepiš ho přesně podle okna."); return; }
    setInvBusy(true);
    try {
      const at = new Date().toISOString();
      const { error: uErr } = await supabase.from("invoices").update({ status: "storno", storno_at: at }).eq("id", inv.id);
      if (uErr) { setError("Storno selhalo (spustil jsi invoice_storno.sql?): " + uErr.message); return; }
      setInvoices((prev) => prev.map((i) => (i.id === inv.id ? { ...i, status: "storno", storno_at: at } : i)));
      // Oznámení klientovi (best-effort – storno platí, i kdyby e-mail selhal).
      if (inv.email) {
        const { error: mErr } = await supabase.rpc("admin_send_email", {
          p_to: inv.email,
          p_subject: `Storno faktury č. ${inv.number} (${monthLabelCs(inv.month)})`,
          p_html: stornoEmailHtml(inv),
          p_attach_url: `https://pohybdoma.cz/api/faktura-pdf/${inv.token}`,
          p_attach_name: `storno-faktura-${inv.number}.pdf`,
          p_tag_value: String(inv.number),
        });
        if (mErr) setError(`Faktura #${inv.number} stornována, ale oznámení se nepodařilo odeslat: ` + mErr.message);
        else setError(`✅ Faktura #${inv.number} stornována a oznámení odesláno na ${inv.email}. Teď můžeš vystavit opravenou.`);
      } else {
        setError(`✅ Faktura #${inv.number} stornována. (Klient nemá e-mail, oznámení neodesláno.)`);
      }
      setStornoInv(null);
    } finally { setInvBusy(false); }
  }
  // Zkušební e-mail sobě – ukázková faktura. NEgeneruje fakturu ani neposouvá číslování.
  async function sendTestInvoiceEmail() {
    if (invBusy) return;
    setError(null); setInvBusy(true);
    try {
      const dd = new Date(); dd.setDate(dd.getDate() + (invCfg?.due_days ?? 7));
      const demo = {
        id: "demo", number: "UKÁZKA", token: "_ukazka", payer_name: "Ukázkový klient",
        bill_name: "Ukázkový klient", address: "Ukázková 1, 252 09 Město", ico: null, dic: null,
        email: BUSINESS.email, month: invMonth,
        issued_on: new Date().toLocaleDateString("sv-SE"), due_on: dd.toLocaleDateString("sv-SE"),
        amount: 11000, vs: "UKÁZKA",
        intro: fillIntro(invCfg?.intro_note, invMonth, "fitness tréninky, přípravu tenistů a sportovní masáže"),
        lines: [
          { date: "", what: "Lekce (Žaneta) — 4× á 900 Kč", amount: 3600 },
          { date: "", what: "Lekce (Jakub) — 4× á 900 Kč", amount: 3600 },
          { date: "", what: "Příprava tenistů (Anička) — 8× á 200 Kč", amount: 1600 },
          { date: "", what: "Kruhový trénink — 4× á 250 Kč", amount: 1000 },
          { date: "", what: "Sportovní masáž — 2× á 600 Kč", amount: 1200 },
        ],
        status: "issued", sent_at: null, paid_at: null,
      } as unknown as InvoiceRow;
      const { error: mErr } = await supabase.rpc("admin_send_email", {
        p_to: BUSINESS.email,
        p_subject: `TEST (ukázka) — Mgr. Jan Schröffel — Faktura za ${monthLabelCs(invMonth)}`,
        p_html: invoiceEmailHtml(demo),
        p_attach_url: `https://pohybdoma.cz/api/faktura-pdf/_ukazka`,
        p_attach_name: `faktura-ukazka.pdf`,
      });
      if (mErr) { setError("Zkušební e-mail selhal (spustil jsi invoice_pdf_attachment.sql a je nasazená nová verze?): " + mErr.message); }
      else { setError(`✅ Zkušební e-mail odeslán na ${BUSINESS.email}. Mrkni do schránky (klidně i do spamu). Žádné číslo se nespotřebovalo.`); }
    } finally { setInvBusy(false); }
  }
  // Rozeslat všechny dosud neodeslané faktury za daný měsíc
  async function sendAllInvoices(month: string) {
    if (invBusy) return;
    setError(null); setInvBusy(true);
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    try {
      const todo = invoices.filter((i) => i.month === month && i.status === "issued" && i.email);
      const noMail = invoices.filter((i) => i.month === month && i.status === "issued" && !i.email);
      if (todo.length === 0 && noMail.length === 0) { setError("Žádné faktury k odeslání."); return; }
      let ok = 0;
      const failed: string[] = [];
      for (let idx = 0; idx < todo.length; idx++) {
        const inv = todo[idx];
        setError(`Odesílám ${idx + 1}/${todo.length}…`);
        // Až 3 pokusy – vyřeší dočasný rate-limit poskytovatele i pomalé generování PDF přílohy.
        let sent = false;
        for (let attempt = 1; attempt <= 3 && !sent; attempt++) {
          sent = await sendInvoice(inv);
          if (!sent && attempt < 3) await sleep(1200);
        }
        if (sent) ok++; else failed.push(`#${inv.number} ${inv.payer_name}`);
        if (idx < todo.length - 1) await sleep(1000); // prodleva mezi fakturami (proti rate-limitu)
      }
      let msg = `Hotovo – odesláno ${ok} z ${todo.length} faktur.`;
      if (failed.length) msg += `  ⚠️ NEODESLÁNO: ${failed.join(", ")} — zkus u nich „Poslat znovu".`;
      if (noMail.length) msg += `  Bez e-mailu (přeskočeno): ${noMail.map((i) => i.payer_name).join(", ")}.`;
      setError(msg);
    } finally { setInvBusy(false); }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  ZPRÁVY KLIENTŮM – hromadné i personalizované maily (oddělené od faktur)
  // ══════════════════════════════════════════════════════════════════════════
  // Tón klienta (ty/vy) – uloží se k němu, příště sedí sám.
  async function setClientTone(id: string, tone: "ty" | "vy") {
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, tone } : c)));
    const { error } = await supabase.from("clients").update({ tone }).eq("id", id);
    if (error) setError("Uložení tónu selhalo (spustil jsi SQL s clients.tone?): " + error.message);
  }
  // E-mail klienta – ruční přepis má přednost, pak vlastní, pak automaticky z faktur.
  function emailOf(c: ClientRow): string {
    const ov = msgEmailOverride[c.id];
    if (ov !== undefined) return ov.trim();
    const own = (c.email ?? "").trim();
    if (own) return own;
    const payer = billingMap.find((m) => m.name === c.name)?.bill_to || c.name;
    const prof = billProfiles.find((p) => p.name === payer);
    return (prof?.email ?? "").trim();
  }
  // Vloží značku do právě upravovaného textu (na pozici kurzoru).
  function insertMsgVar(token: string) {
    const el = taRef.current;
    const cur = msgActive === "vy" ? msgBodyVy : msgBodyTy;
    const setter = msgActive === "vy" ? setMsgBodyVy : setMsgBodyTy;
    if (!el) { setter(cur + token); return; }
    const s = el.selectionStart ?? cur.length;
    const e = el.selectionEnd ?? cur.length;
    setter(cur.slice(0, s) + token + cur.slice(e));
    requestAnimationFrame(() => { try { el.focus(); const p = s + token.length; el.setSelectionRange(p, p); } catch { /* ignore */ } });
  }
  // Zakončení podle tónu – novoroční přání (vlastní podpis „Honza" je grafický blok níž).
  function msgPodpis(tone: string) {
    return tone === "vy"
      ? "Do nového roku Vám přeju hlavně pevné zdraví a spoustu energie plnit si svoje přání."
      : "Do nového roku Ti přeju hlavně pevné zdraví a spoustu energie plnit si svoje přání.";
  }
  // Oslovení klienta (ručně vyplněné `oslic`, jinak přibližný 5. pád z křestního).
  function msgOslic(c: ClientRow) {
    return (c.oslic && c.oslic.trim()) || vocativeCs(firstNameOf(c.name));
  }
  // Chodí klient i na kruháč (dvě služby → extra sleva)? Ručně má přednost, jinak z kruháč-členů.
  function isKruhac(c: ClientRow): boolean {
    const ov = msgKruhac[c.id];
    if (ov !== undefined) return ov;
    const nm = c.name.trim().toLowerCase();
    return blockMembers.some((bm) => (bm.name ?? "").trim().toLowerCase() === nm);
  }
  // Dosadí proměnné do textu pro konkrétního klienta (nebo vrátí jeho ruční úpravu).
  // forceTone: pro vzorový náhled šablony (ignoruje ruční úpravu, použije zvolenou verzi).
  function msgFill(c: ClientRow, forceTone?: "ty" | "vy"): string {
    const tone = forceTone ?? (c.tone === "ty" ? "ty" : "vy");
    const base = forceTone ? (tone === "ty" ? msgBodyTy : msgBodyVy) : (msgOverride[c.id] ?? (tone === "ty" ? msgBodyTy : msgBodyVy));
    const cena = (msgPrice[c.id] ?? "").trim();
    const cenaTxt = cena || "…";
    // Celá věta o slevě + výsledné ceně. U kruháčových (2 služby) se spojí a přidá 500 Kč dolů.
    const sleva = isKruhac(c)
      ? (tone === "ty"
        ? `Dlouhodobým klientům se ale chci odvděčit za důvěru a věrnost, a protože u mě chodíš i na kruháč, přidávám za dvě služby ještě 500 Kč dolů — pro Tebe tak platí ${cenaTxt} Kč/h.`
        : `Dlouhodobým klientům se ale chci odvděčit za důvěru a věrnost, a protože u mě chodíte i na kruháč, přidávám za dvě služby ještě 500 Kč dolů — pro Vás tak platí ${cenaTxt} Kč/h.`)
      : (tone === "ty"
        ? `Dlouhodobým klientům se ale chci odvděčit za důvěru a věrnost — pro Tebe proto platí ${cenaTxt} Kč/h.`
        : `Dlouhodobým klientům se ale chci odvděčit za důvěru a věrnost — pro Vás proto platí ${cenaTxt} Kč/h.`);
    return base
      .replace(/\{jmeno\}/g, msgOslic(c))
      .replace(/\{cena_novi\}/g, msgCenaNovi.trim())
      .replace(/\{sleva\}/g, sleva)
      .replace(/\{cena\}/g, cenaTxt)
      .replace(/\{sluzba\}/g, msgSluzba.trim())
      .replace(/\{platnost\}/g, msgPlatnost.trim())
      .replace(/\{podpis\}/g, msgPodpis(tone));
  }
  // Používá šablona pro daného klienta cenu ({cena} nebo {sleva})? (kvůli upozornění na chybějící cenu)
  function msgNeedsPrice(c: ClientRow): boolean {
    const tone = c.tone === "ty" ? "ty" : "vy";
    const body = msgOverride[c.id] ?? (tone === "ty" ? msgBodyTy : msgBodyVy);
    return body.includes("{cena}") || body.includes("{sleva}");
  }
  // Celé HTML e-mailu pro klienta (hlavička s logem + text + patička).
  function msgEmailHtml(c: ClientRow, forceTone?: "ty" | "vy"): string {
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Helvetica,Arial,sans-serif";
    const bodyHtml = escHtml(msgFill(c, forceTone)).split(/\n{2,}/)
      .map((p) => `<p style="margin:0 0 15px;color:#334155;font-size:15px;line-height:1.6">${p.replace(/\n/g, "<br>")}</p>`).join("");
    const header = msgHeader
      ? `<tr><td style="background:#062A6B;height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0">&nbsp;</td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:28px 28px 18px;text-align:center;border-bottom:1px solid #eef2f7">
      <img src="https://pohybdoma.cz/LOGO.png" alt="POHYB DOMA" width="200" style="display:block;margin:0 auto 12px;width:200px;max-width:72%;height:auto">
      ${msgHeaderTitle.trim()
        ? `<div style="font-size:22px;font-weight:bold;color:#062A6B;letter-spacing:.3px">${escHtml(msgHeaderTitle.trim())}</div>`
        : `<div style="font-size:23px;font-weight:bold;color:#062A6B;letter-spacing:.3px">Mgr. Jan Schröffel</div><div style="font-size:13px;color:#64748b;margin-top:3px">lektor pohybu · pohybdoma.cz</div>`}
    </td></tr>`
      : `<tr><td style="background:#062A6B;height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0">&nbsp;</td></tr>`;
    return `
<div style="background:#eef2f7;padding:24px 10px;font-family:${font}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;border-collapse:collapse">
    ${header}
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:24px 28px 6px">${bodyHtml}</td></tr>
    <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:0 28px 24px">
      <img src="https://pohybdoma.cz/podpis-honza.png" alt="Honza" width="150" height="63" style="display:block;width:150px;height:auto;margin:0 0 4px">
      <div style="font-size:13px;color:#64748b">Jan Schröffel · POHYB DOMA · lektor pohybu</div>
    </td></tr>
    <tr><td bgcolor="#f8fafc" style="background:#f8fafc;border-radius:0 0 16px 16px;padding:20px 28px;text-align:center;color:#94a3b8;font-size:12px;line-height:1.7">
      <span style="color:#062A6B;font-weight:bold;font-size:13px">Honza — POHYB DOMA</span><br>
      ${BUSINESS.name} · ${BUSINESS.address} · IČO ${BUSINESS.ico}<br>
      <a href="https://pohybdoma.cz" style="color:#1976FF;text-decoration:none">pohybdoma.cz</a>
    </td></tr>
  </table>
</div>`.trim();
  }
  // Načte stavy doručení z webhooků (tabulka email_delivery) a naindexuje podle e-mailu.
  const loadMsgDelivery = useCallback(async () => {
    setMsgDelivBusy(true);
    try {
      const { data, error } = await supabase.from("email_delivery").select("email, status, last_subject, delivered_at, opened_at, bounced_at");
      if (!error && Array.isArray(data)) {
        const map: Record<string, DelivRow> = {};
        for (const r of data as (DelivRow & { email: string })[]) {
          if (r.email) map[r.email.toLowerCase()] = { status: r.status, last_subject: r.last_subject, delivered_at: r.delivered_at, opened_at: r.opened_at, bounced_at: r.bounced_at };
        }
        setMsgDelivery(map);
      }
    } finally { setMsgDelivBusy(false); }
  }, []);
  // Při otevření záložky Zprávy načti stavy doručení a pak je automaticky obnovuj každých 30 s.
  useEffect(() => {
    if (tab !== "zpravy") return;
    loadMsgDelivery();
    const id = setInterval(loadMsgDelivery, 30000);
    return () => clearInterval(id);
  }, [tab, loadMsgDelivery]);

  // Příjemci: vybraní klienti, kterým umíme zjistit e-mail (vlastní nebo z faktur).
  function msgRecipients(): ClientRow[] {
    return clients.filter((c) => msgTo.has(c.id) && emailOf(c));
  }
  // Pošle jednu zprávu konkrétnímu klientovi.
  async function sendOneMsg(c: ClientRow): Promise<boolean> {
    const to = emailOf(c);
    if (!to) return false;
    const { error } = await supabase.rpc("admin_send_email", {
      p_to: to, p_subject: msgSubject.trim(), p_html: msgEmailHtml(c),
    });
    if (error) { setMsgStatus({ kind: "err", text: `❌ Zpráva pro ${c.name} selhala: ${error.message}` }); return false; }
    setMsgSent((m) => ({ ...m, [c.id]: Date.now() }));
    return true;
  }
  // Pošle jednu zprávu z náhledové karty (s potvrzením).
  async function sendMsgTo(c: ClientRow) {
    if (msgBusy) return;
    if (!msgSubject.trim()) { setMsgStatus({ kind: "err", text: "Doplň předmět e-mailu." }); return; }
    const to = emailOf(c);
    if (!to) { setMsgStatus({ kind: "err", text: `${c.name} nemá e-mail (ani ve fakturách).` }); return; }
    if (!confirm(`Poslat zprávu klientovi ${c.name} (${to})?`)) return;
    setMsgBusy(true); setMsgStatus({ kind: "info", text: `Odesílám na ${c.name}…` });
    try {
      const ok = await sendOneMsg(c);
      if (ok) setMsgStatus({ kind: "ok", text: `✅ Odesláno na ${c.name} (${to}).` });
    } finally { setMsgBusy(false); }
  }
  // Hromadné rozeslání vybraným – 1s prodleva, 1 opakování při chybě, výpis co neprošlo.
  async function sendAllMsg() {
    if (msgBusy) return;
    if (!msgSubject.trim()) { setMsgStatus({ kind: "err", text: "Doplň předmět e-mailu." }); return; }
    const targets = msgRecipients();
    if (!targets.length) { setMsgStatus({ kind: "err", text: "Nikdo vybraný (nebo vybraní nemají e-mail)." }); return; }
    const missing = targets.filter((c) => msgNeedsPrice(c) && !(msgPrice[c.id] ?? "").trim());
    if (missing.length && !confirm(`U ${missing.length} lidí chybí cena ({cena}): ${missing.map((c) => c.name).join(", ")}.\nOdeslat i tak?`)) return;
    if (!confirm(`Odeslat ${targets.length} ${targets.length === 1 ? "zprávu" : "zpráv"}?\nPředmět: „${msgSubject.trim()}"`)) return;
    setMsgBusy(true);
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    try {
      let ok = 0;
      const failed: string[] = [];
      for (let i = 0; i < targets.length; i++) {
        setMsgStatus({ kind: "info", text: `Odesílám ${i + 1}/${targets.length}… (${targets[i].name})` });
        let sent = false;
        for (let attempt = 1; attempt <= 2 && !sent; attempt++) {
          sent = await sendOneMsg(targets[i]);
          if (!sent && attempt < 2) await sleep(1200);
        }
        if (sent) ok++; else failed.push(targets[i].name);
        if (i < targets.length - 1) await sleep(1000);
      }
      let msg = `✅ Hotovo – odesláno ${ok} z ${targets.length}.`;
      if (failed.length) msg += `  ⚠️ NEODESLÁNO: ${failed.join(", ")} — zkus u nich „Poslat".`;
      setMsgStatus({ kind: failed.length ? "err" : "ok", text: msg });
    } finally { setMsgBusy(false); }
  }
  // Přepnutí „zaplaceno" na faktuře
  async function setInvoicePaid(inv: InvoiceRow, paid: boolean) {
    setError(null);
    const paidAt = paid ? new Date().toISOString() : null;
    const status = paid ? "paid" : (inv.sent_at ? "sent" : "issued");
    const { error } = await supabase.from("invoices").update({ status, paid_at: paidAt }).eq("id", inv.id);
    if (error) { setError("Uložení úhrady faktury selhalo: " + error.message); return; }
    setInvoices((prev) => prev.map((i) => (i.id === inv.id ? { ...i, status, paid_at: paidAt } : i)));
  }
  // Připomínka k lekci v kalendáři (datum + čas). Prázdný text = smazat.
  async function saveLessonNote(date: string, time: string, note: string) {
    setError(null);
    if (!note) {
      const { error } = await supabase.from("lesson_notes").delete().eq("date", date).eq("time", time);
      if (error) { setError("Smazání připomínky selhalo (spustil jsi lesson_notes.sql?): " + error.message); return; }
      setLessonNotes((prev) => prev.filter((n) => !(n.date === date && n.time === time)));
      return;
    }
    const { error } = await supabase.from("lesson_notes").upsert({ date, time, note }, { onConflict: "date,time" });
    if (error) { setError("Uložení připomínky selhalo (spustil jsi lesson_notes.sql?): " + error.message); return; }
    setLessonNotes((prev) => {
      const rest = prev.filter((n) => !(n.date === date && n.time === time));
      return [...rest, { date, time, note }];
    });
  }
  // Zrušení KONKRÉTNÍHO termínu pravidelné lekce (lektor) → uvolní se + klientovi mail
  async function cancelOccurrence(recId: string, date: string) {
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("recurring_cancellations").insert({ recurring_id: recId, date, cancelled_by: user?.id ?? null });
    if (error) { setError("Zrušení termínu selhalo (spustil jsi recurring.sql?): " + error.message); return; }
    const { data } = await supabase.from("recurring_cancellations").select("recurring_id, date, cancelled_by, moved, billed");
    if (data) setRecCancels(data as { recurring_id: string; date: string; cancelled_by: string | null; moved: boolean; billed: boolean }[]);
  }
  // Pozdě omluvený termín pravidelné lekce: lektor NEmusí přijít, ale klient PLATÍ (hodina propadá, plná cena).
  async function lateExcuseOccurrence(recId: string, date: string) {
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    // Přepíše i případné dřívější (včasné) zrušení na stejném termínu → nově se fakturuje.
    await supabase.from("recurring_cancellations").delete().eq("recurring_id", recId).eq("date", date);
    const { error } = await supabase.from("recurring_cancellations").insert({ recurring_id: recId, date, cancelled_by: user?.id ?? null, billed: true });
    if (error) { setError("Označení pozdě omluveno selhalo (spustil jsi recurring_late_excuse.sql?): " + error.message); return; }
    const { data } = await supabase.from("recurring_cancellations").select("recurring_id, date, cancelled_by, moved, billed");
    if (data) setRecCancels(data as { recurring_id: string; date: string; cancelled_by: string | null; moved: boolean; billed: boolean }[]);
  }
  // Obnovit zrušený termín (vrátit lekci) – smaže storno záznam
  async function restoreOccurrence(recId: string, date: string) {
    setError(null);
    const { error } = await supabase.from("recurring_cancellations").delete().eq("recurring_id", recId).eq("date", date);
    if (error) { setError("Obnovení lekce selhalo: " + error.message); return; }
    setRecCancels((prev) => prev.filter((c) => !(c.recurring_id === recId && c.date === date)));
  }
  // Přesun konkrétního termínu lektorem → uvolní původní, vytvoří nový, klientovi mail+bublina
  async function adminMoveOccurrence(recId: string, origDate: string, newDate: string, newTime: string) {
    setError(null);
    const { error } = await supabase.rpc("admin_move_lesson", { p_recurring: recId, p_orig_date: origDate, p_new_date: newDate, p_new_time: newTime });
    if (error) { setError("Přesun selhal (spustil jsi move_lesson.sql?): " + error.message); return; }
    const [c, l] = await Promise.all([
      supabase.from("recurring_cancellations").select("recurring_id, date, cancelled_by, moved, billed"),
      supabase.from("lesson_plans").select("*").order("date").order("time"),
    ]);
    if (c.data) setRecCancels(c.data as { recurring_id: string; date: string; cancelled_by: string | null; moved: boolean; billed: boolean }[]);
    if (l.data) setLessons(l.data as LessonRow[]);
  }
  // Zrušení konkrétního výskytu bloku (skupinovka dneska není) → nepočítá se
  async function cancelBlockOccurrence(blockId: string, date: string) {
    setError(null);
    const { error } = await supabase.from("recurring_block_cancellations").insert({ block_id: blockId, date });
    if (error) { setError("Zrušení bloku selhalo (spustil jsi block_cancellations.sql?): " + error.message); return; }
    setBlockCancels((prev) => [...prev, { block_id: blockId, date }]);
  }
  async function restoreBlockOccurrence(blockId: string, date: string) {
    setError(null);
    const { error } = await supabase.from("recurring_block_cancellations").delete().eq("block_id", blockId).eq("date", date);
    if (error) { setError("Obnovení bloku selhalo: " + error.message); return; }
    setBlockCancels((prev) => prev.filter((c) => !(c.block_id === blockId && c.date === date)));
  }
  // Otevřít hodinu pro veřejnost z kalendáře – jen tento den / každý týden / zavřít
  async function openOnce(date: string, time: string) {
    setError(null);
    const { error } = await supabase.from("availability_overrides").upsert({ date, time, status: "free" }, { onConflict: "date,time" });
    if (error) { setError("Otevření hodiny selhalo: " + error.message); return; }
    const { data } = await supabase.from("availability_overrides").select("*").order("date");
    if (data) setOverrides(data as OverrideRow[]);
  }
  async function openWeekly(weekday: number, time: string) {
    setError(null);
    const { error } = await supabase.from("availability_weekly").upsert({ weekday, time, is_free: true }, { onConflict: "weekday,time" });
    if (error) { setError("Otevření hodiny selhalo: " + error.message); return; }
    const { data } = await supabase.from("availability_weekly").select("weekday,time,is_free");
    if (data) setWeekly(data as WeeklyRow[]);
  }
  async function closeOpen(date: string, time: string) {
    setError(null);
    if (overrides.some((o) => o.date === date && o.time === time && o.status === "free")) {
      const { error } = await supabase.from("availability_overrides").delete().eq("date", date).eq("time", time);
      if (error) { setError("Zavření selhalo: " + error.message); return; }
      setOverrides((prev) => prev.filter((o) => !(o.date === date && o.time === time)));
    } else {
      const wd = new Date(date + "T00:00:00").getDay();
      const { error } = await supabase.from("availability_weekly").delete().eq("weekday", wd).eq("time", time);
      if (error) { setError("Zavření selhalo: " + error.message); return; }
      setWeekly((prev) => prev.filter((w) => !(w.weekday === wd && w.time === time)));
    }
  }
  // ── Pravidelné bloky (MS GEM, kroužky…) ──
  async function addBlock() {
    if (!blkLabel.trim()) { setError("Zadej název bloku (např. MS GEM – tenisová akademie)."); return; }
    if (blkEnd <= blkStart) { setError("Konec bloku musí být později než začátek."); return; }
    setError(null);
    const { error } = await supabase.from("recurring_blocks").insert({
      weekday: Number(blkWeekday),
      start_time: blkStart,
      end_time: blkEnd,
      label: blkLabel.trim(),
      category: blkCategory,
      price_kc: blkPrice.trim() === "" ? null : Number(blkPrice),
      bill_mode: blkMode,
    });
    if (error) { setError("Uložení bloku selhalo (spustil jsi recurring_blocks.sql?): " + error.message); return; }
    setBlkLabel(""); setBlkPrice("");
    const { data } = await supabase.from("recurring_blocks").select("*").order("weekday").order("start_time");
    if (data) setBlocks(data as BlockRow[]);
  }
  async function deleteBlock(id: string) {
    setError(null);
    const { error } = await supabase.from("recurring_blocks").delete().eq("id", id);
    if (error) { setError("Smazání bloku selhalo: " + error.message); return; }
    setBlocks((prev) => prev.filter((x) => x.id !== id));
  }
  async function updateBlock(id: string) {
    if (ebEnd <= ebStart) { setError("Konec bloku musí být později než začátek."); return; }
    setError(null);
    const { error } = await supabase.from("recurring_blocks").update({
      weekday: Number(ebWeekday), start_time: ebStart, end_time: ebEnd, label: ebLabel.trim(), category: ebCategory,
      price_kc: ebPrice.trim() === "" ? null : Number(ebPrice),
      bill_mode: ebMode,
    }).eq("id", id);
    if (error) { setError("Úprava bloku selhala: " + error.message); return; }
    setEditBlockId(null);
    const { data } = await supabase.from("recurring_blocks").select("*").order("weekday").order("start_time");
    if (data) setBlocks(data as BlockRow[]);
  }
  // ── Skupinové lekce: soupiska + docházka ──
  async function addBlockMember(blockId: string) {
    const name = (newMemberName[blockId] || "").trim();
    if (!name) return;
    setError(null);
    const { error } = await supabase.from("block_members").insert({ block_id: blockId, name });
    if (error) { setError("Přidání do skupiny selhalo (spustil jsi group_attendance.sql?): " + error.message); return; }
    setNewMemberName((p) => ({ ...p, [blockId]: "" }));
    const { data } = await supabase.from("block_members").select("id, block_id, name").order("name");
    if (data) setBlockMembers(data as { id: string; block_id: string; name: string }[]);
  }
  // Přidat člověka do soupisky skupiny přímo z kalendáře (jménem). Nepřidává duplicity.
  async function addBlockMemberNamed(blockId: string, name: string) {
    const nm = name.trim();
    if (!nm) return;
    setError(null);
    if (blockMembers.some((m) => m.block_id === blockId && m.name.trim().toLowerCase() === nm.toLowerCase())) return;
    const { error } = await supabase.from("block_members").insert({ block_id: blockId, name: nm });
    if (error) { setError("Přidání do skupiny selhalo: " + error.message); return; }
    const { data } = await supabase.from("block_members").select("id, block_id, name").order("name");
    if (data) setBlockMembers(data as { id: string; block_id: string; name: string }[]);
  }
  async function deleteBlockMember(id: string) {
    setError(null);
    const { error } = await supabase.from("block_members").delete().eq("id", id);
    if (error) { setError("Odebrání ze skupiny selhalo: " + error.message); return; }
    setBlockMembers((prev) => prev.filter((m) => m.id !== id));
  }
  // Přepnutí docházky (přítomen/nepřítomen) pro daný den skupiny
  async function toggleAttendance(blockId: string, date: string, name: string, present: boolean) {
    setError(null);
    // Pojistka: bez platného data (YYYY-MM-DD) nikdy nezapisuj – ať se nepřepíše jiný den.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError("Docházku nešlo uložit: chybí datum lekce."); return; }
    if (present) {
      // ignoreDuplicates = jen VLOŽ, nikdy neUPDATuj jiný řádek (žádné přepsání jiného dne)
      const { error } = await supabase.from("block_attendance").upsert({ block_id: blockId, date, name }, { onConflict: "block_id,date,name", ignoreDuplicates: true });
      if (error) { setError("Uložení docházky selhalo (spustil jsi group_attendance.sql?): " + error.message); return; }
      setBlockAttendance((prev) => prev.some((a) => a.block_id === blockId && a.date === date && a.name === name) ? prev : [...prev, { block_id: blockId, date, name }]);
    } else {
      const { error } = await supabase.from("block_attendance").delete().eq("block_id", blockId).eq("date", date).eq("name", name);
      if (error) { setError("Uložení docházky selhalo: " + error.message); return; }
      setBlockAttendance((prev) => prev.filter((a) => !(a.block_id === blockId && a.date === date && a.name === name)));
    }
  }
  // Pravidelná lekce založená přímo z kalendáře (den → weekday). Propojí účet klienta, pokud sedí e-mail.
  async function addRecurringFromCalendar(weekday: number, time: string, clientName: string, note: string, priceKc: number | null, serviceKey?: string | null, since?: string | null) {
    if (!clientName.trim()) return;
    setError(null);
    const roster = clients.find((c) => c.name === clientName.trim());
    let clientId: string | null = null;
    if (roster?.email) {
      const { data: prof } = await supabase.from("profiles").select("id").eq("email", roster.email).maybeSingle();
      if (prof) clientId = prof.id as string;
    }
    const { error } = await supabase.from("recurring_lessons").insert({
      client_name: clientName.trim(),
      client_id: clientId,
      weekday,
      time,
      price_kc: priceKc,
      note: note.trim() || null,
      service_key: serviceKey || "fitness",
      since: since || null,
    });
    if (error) { setError("Uložení pravidelné lekce selhalo (spustil jsi recurring.sql?): " + error.message); return; }
    const { data } = await supabase.from("recurring_lessons").select("*").order("weekday").order("time");
    if (data) setRecurring(data as RecurringRow[]);
  }

  // ── Členové (úroveň přístupu) ──
  async function setMemberTier(id: string, newTier: UserTier) {
    setError(null);
    const prev = members;
    // optimisticky
    setMembers((m) => m.map((x) => (x.id === id ? { ...x, tier: tierToDb(newTier) } : x)));
    const { error } = await supabase.rpc("set_user_tier", {
      target_id: id,
      new_tier: tierToDb(newTier),
    });
    if (error) {
      setMembers(prev);
      setError(
        "Změna úrovně selhala. Spustil jsi v Supabase membership.sql? (" + error.message + ")"
      );
      return;
    }
    refreshMember(id); // dotáhne nově orazítkovaná data (od/do)
  }

  async function refreshMember(id: string) {
    const { data } = await supabase
      .from("profiles")
      .select("id,email,full_name,tier,tier_since,tier_until,bonus_days")
      .eq("id", id)
      .maybeSingle();
    if (data) setMembers((m) => m.map((x) => (x.id === id ? (data as Member) : x)));
  }

  async function addDays(id: string, tierDb: string, days: number, logIncome: boolean) {
    setError(null);
    const { error } = await supabase.rpc("add_membership_days", { target_id: id, p_tier: tierDb, p_days: days, p_log_income: logIncome });
    if (error) {
      setError("Přidání dní selhalo (spustil jsi membership_dates.sql?): " + error.message);
      return;
    }
    refreshMember(id);
    supabase.from("finance_entries").select("*").order("at", { ascending: false }).then(({ data }) => { if (data) setFinEntries(data as FinEntry[]); });
  }

  function genKickCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez matoucích 0/O/1/I
    return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  }
  function startKick(id: string) {
    setKickId(id);
    setKickCode(genKickCode());
    setKickInput("");
    setError(null);
  }
  function cancelKick() {
    setKickId(null);
    setKickCode("");
    setKickInput("");
  }
  async function confirmKick(id: string) {
    setKickBusy(true);
    setError(null);
    const { error } = await supabase.rpc("admin_kick_member", { target_id: id });
    setKickBusy(false);
    if (error) {
      setError("Vyhození selhalo (spustil jsi admin_kick.sql?): " + error.message);
      return;
    }
    setMembers((m) => m.filter((x) => x.id !== id));
    cancelKick();
  }

  // ── Správa rezervací (stav) ──
  async function updateBookingStatus(id: string, status: string) {
    setError(null);
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (error) { setError("Změna stavu rezervace selhala: " + error.message); return; }
    setBookings((bs) => bs.map((b) => (b.id === id ? { ...b, status } : b)));
  }
  function startStorno(id: string) { setStornoId(id); setStornoCode(genKickCode()); setStornoInput(""); setError(null); }
  function cancelStorno() { setStornoId(null); setStornoCode(""); setStornoInput(""); }
  async function confirmStorno(id: string) {
    setStornoBusy(true);
    await updateBookingStatus(id, "no_show");
    setStornoBusy(false);
    cancelStorno();
  }

  // ── Onboarding průvodce ──
  async function loadOnb() {
    const { data } = await supabase.from("onboarding_steps").select("*").order("position");
    if (data) setOnbSteps(data as OnbStep[]);
  }
  function resetOb() { setObEditId(null); setObTitle(""); setObBody(""); setObHref(""); setObImage(null); setObCx(50); setObCy(50); setObRadius(10); }
  async function uploadObImage(file: File) {
    setObUploading(true); setError(null);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `onboarding/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await supabase.storage.from("community").upload(path, file, { upsert: true });
    setObUploading(false);
    if (error) { setError("Nahrání obrázku selhalo: " + error.message); return; }
    setObImage(supabase.storage.from("community").getPublicUrl(path).data.publicUrl);
  }
  async function saveStep() {
    if (!obTitle.trim()) { setError("Vyplň nadpis kroku."); return; }
    setError(null);
    const hrefRaw = obHref.trim();
    const href = hrefRaw ? (/^https?:\/\//.test(hrefRaw) ? hrefRaw : "/" + hrefRaw.replace(/^\/+/, "")) : null;
    const payload = { title: obTitle.trim(), body: obBody.trim(), href, image_url: obImage, cx: obCx, cy: obCy, radius: obRadius };
    if (obEditId) {
      const { error } = await supabase.from("onboarding_steps").update(payload).eq("id", obEditId);
      if (error) { setError("Uložení selhalo (spustil jsi onboarding.sql?): " + error.message); return; }
    } else {
      const pos = (onbSteps[onbSteps.length - 1]?.position ?? 0) + 1;
      const { error } = await supabase.from("onboarding_steps").insert({ ...payload, position: pos });
      if (error) { setError("Uložení selhalo (spustil jsi onboarding.sql?): " + error.message); return; }
    }
    resetOb(); loadOnb();
  }
  function editStep(s: OnbStep) { setObEditId(s.id); setObTitle(s.title); setObBody(s.body); setObHref(s.href ?? ""); setObImage(s.image_url); setObCx(s.cx); setObCy(s.cy); setObRadius(s.radius); }
  async function deleteStep(id: number) { await supabase.from("onboarding_steps").delete().eq("id", id); if (obEditId === id) resetOb(); loadOnb(); }
  async function moveStep(id: number, dir: -1 | 1) {
    const idx = onbSteps.findIndex((s) => s.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= onbSteps.length) return;
    const a = onbSteps[idx], b = onbSteps[j];
    await supabase.from("onboarding_steps").update({ position: b.position }).eq("id", a.id);
    await supabase.from("onboarding_steps").update({ position: a.position }).eq("id", b.id);
    loadOnb();
  }

  // ── Recenze ──
  async function addReview(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const rating = Math.min(5, Math.max(1, Number(rvRating) || 5));
    const { error } = await supabase.from("reviews").insert({
      author_name: rvName.trim(),
      place: rvPlace.trim() || null,
      rating,
      text: rvText.trim(),
      approved: true,
    });
    if (error) { setError("Recenzi se nepodařilo uložit: " + error.message); return; }
    setRvName(""); setRvPlace(""); setRvRating("5"); setRvText("");
    loadData();
  }
  async function deleteReview(id: string) {
    setError(null);
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) { setError("Smazání recenze selhalo: " + error.message); return; }
    setReviews((prev) => prev.filter((x) => x.id !== id));
  }
  async function toggleReviewApproved(id: string, approved: boolean) {
    setError(null);
    const { error } = await supabase.from("reviews").update({ approved: !approved }).eq("id", id);
    if (error) { setError("Změna stavu recenze selhala: " + error.message); return; }
    setReviews((prev) => prev.map((x) => (x.id === id ? { ...x, approved: !approved } : x)));
  }
  async function handleReviewDrop(target: number) {
    if (dragIdx === null || dragIdx === target) { setDragIdx(null); return; }
    const arr = [...reviews];
    const [moved] = arr.splice(dragIdx, 1);
    arr.splice(target, 0, moved);
    setReviews(arr);
    setDragIdx(null);
    setError(null);
    const { error } = await Promise.all(
      arr.map((r, i) => supabase.from("reviews").update({ position: i }).eq("id", r.id))
    ).then(() => ({ error: null })).catch((e) => ({ error: e }));
    if (error) setError("Uložení pořadí selhalo. Spustil jsi reviews_order.sql?");
  }

  // ── Produkty ──
  function resetProductForm() {
    setPrEditId(null); setPrName(""); setPrSlug(""); setPrTagline("");
    setPrDesc(""); setPrPrice(""); setPrAccent("blue"); setPrPosition("0"); setPrPublished(false);
  }
  function editProduct(p: ProductRow) {
    setPrEditId(p.id);
    setPrName(p.name); setPrSlug(p.slug ?? ""); setPrTagline(p.tagline);
    setPrDesc(p.description); setPrPrice(p.price); setPrAccent(p.accent);
    setPrPosition(String(p.position)); setPrPublished(p.published);
  }
  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!prName.trim()) return;
    const payload = {
      name: prName.trim(),
      slug: prSlug.trim() || null,
      tagline: prTagline.trim(),
      description: prDesc.trim(),
      price: prPrice.trim(),
      accent: prAccent,
      position: Number(prPosition) || 0,
      published: prPublished,
    };
    const { error } = prEditId
      ? await supabase.from("products").update(payload).eq("id", prEditId)
      : await supabase.from("products").insert(payload);
    if (error) { setError("Produkt se nepodařilo uložit (spustil jsi products.sql?): " + error.message); return; }
    resetProductForm();
    const { data } = await supabase.from("products").select("*").order("position");
    if (data) setProducts(data as ProductRow[]);
  }
  async function deleteProduct(id: string) {
    setError(null);
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) { setError("Smazání produktu selhalo: " + error.message); return; }
    setProducts((prev) => prev.filter((x) => x.id !== id));
    if (prEditId === id) resetProductForm();
  }
  async function toggleProductPublished(id: string, published: boolean) {
    setError(null);
    const { error } = await supabase.from("products").update({ published: !published }).eq("id", id);
    if (error) { setError("Změna zveřejnění selhala: " + error.message); return; }
    setProducts((prev) => prev.map((x) => (x.id === id ? { ...x, published: !published } : x)));
  }

  // ── Videa ──
  async function addVideo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!viTitle.trim()) return;
    // PRAV-9: video s kontraindikacemi nesmí jít ven bez textu upozornění.
    if (viUnsuitable.length > 0 && !viCaution.trim()) {
      setError(`Vybral jsi, pro koho video NENÍ vhodné (sekce „Nevhodné pro"), ale chybí text upozornění. Doplň pole „Upozornění / kontraindikace", než video uložíš a zveřejníš.`);
      return;
    }
    const row = {
      slug: `${slugifyVideo(viTitle)}-${Math.random().toString(36).slice(2, 5)}`,
      title: viTitle.trim(),
      description: viDesc.trim(),
      access_level: viAccess,
      body_parts: viBody,
      difficulty: viDiff,
      duration_seconds: Number(viDur) || 0,
      cf_uid: viCf.trim() || null,
      tags: toArr(viTags),
      caution: viCaution.trim() || null,
      systems: viSystems,
      props: viProps,
      problem_types: viGoal,
      unsuitable_for: viUnsuitable,
      published: true,
    };
    const { error } = await supabase.from("videos").insert(row);
    if (error) { setError("Video se nepodařilo uložit: " + error.message); return; }
    setViTitle(""); setViDesc(""); setViAccess("FREE"); setViDiff("začátečník");
    setViDur(""); setViCf(""); setViTags(""); setViCaution("");
    setViBody([]); setViSystems([]); setViProps([]); setViGoal([]); setViUnsuitable([]);
    loadData();
  }
  async function deleteVideo(id: string) {
    setError(null);
    const { error } = await supabase.from("videos").delete().eq("id", id);
    if (error) { setError("Smazání videa selhalo: " + error.message); return; }
    setVideos((prev) => prev.filter((x) => x.id !== id));
  }
  async function toggleVideoPublished(id: string, published: boolean) {
    setError(null);
    // PRAV-9: při zveřejňování (published === false → zapínáme) ověř, že rizikové video má upozornění.
    if (!published) {
      const v = videos.find((x) => x.id === id);
      if (v && (v.unsuitable_for?.length ?? 0) > 0 && !v.caution?.trim()) {
        setError(`Tohle video má vyplněné kontraindikace (sekce „Nevhodné pro"), ale chybí text upozornění. Doplň upozornění (edituj video v DB), než ho zveřejníš.`);
        return;
      }
    }
    const { error } = await supabase.from("videos").update({ published: !published }).eq("id", id);
    if (error) { setError("Změna stavu videa selhala: " + error.message); return; }
    setVideos((prev) => prev.map((x) => (x.id === id ? { ...x, published: !published } : x)));
  }
  async function importMockVideos() {
    setImporting(true);
    setError(null);
    const rows = MOCK_VIDEOS.map((v) => ({
      slug: v.slug,
      title: v.title,
      description: v.description,
      access_level: v.accessLevel,
      body_parts: v.bodyParts,
      difficulty: v.difficulty,
      problem_types: v.problemTypes,
      equipment: v.equipment,
      tags: v.tags,
      duration_seconds: v.durationSeconds,
      caution: v.caution ?? null,
      published: true,
    }));
    const { error } = await supabase.from("videos").upsert(rows, { onConflict: "slug", ignoreDuplicates: true });
    setImporting(false);
    if (error) { setError("Import selhal: " + error.message); return; }
    loadData();
  }

  // ── LIVE streamy ──
  async function addStream(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!stTitle.trim() || !stWhen) { setError("Vyplň název a datum/čas streamu."); return; }
    const { error } = await supabase.from("streams").insert({
      title: stTitle.trim(),
      description: stDesc.trim(),
      starts_at: new Date(stWhen).toISOString(),
      embed_url: stEmbed.trim() || null,
      recording_url: stRec.trim() || null,
    });
    if (error) { setError("Stream se nepodařilo uložit: " + error.message); return; }
    setStTitle(""); setStDesc(""); setStWhen(""); setStEmbed(""); setStRec("");
    loadData();
  }
  async function deleteStream(id: string) {
    setError(null);
    const { error } = await supabase.from("streams").delete().eq("id", id);
    if (error) { setError("Smazání streamu selhalo: " + error.message); return; }
    setStreams((prev) => prev.filter((x) => x.id !== id));
  }

  // ── Měsíční výzva ──
  async function publishChallenge(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!chTitle.trim()) { setError("Vyplň název výzvy."); return; }
    await supabase.from("challenges").update({ active: false }).eq("active", true);
    const base = { title: chTitle.trim(), body: chBody.trim(), active: true };
    const withVideo = chVideo.trim() ? { ...base, video_uid: chVideo.trim() } : base;
    let { error } = await supabase.from("challenges").insert(withVideo);
    if (error && chVideo.trim()) {
      // možná ještě není sloupec video_uid → ulož aspoň výzvu bez videa
      ({ error } = await supabase.from("challenges").insert(base));
      if (!error) { setError("Výzva uložena, ale video se nepřidalo – spusť v Supabase challenge_video.sql."); }
    }
    if (error) { setError("Výzvu se nepodařilo uložit: " + error.message); return; }
    setChTitle(""); setChBody(""); setChVideo("");
    loadData();
  }
  async function clearChallenge() {
    setError(null);
    await supabase.from("challenges").update({ active: false }).eq("active", true);
    setChallenge(null);
  }

  // ── Odběratelé newsletteru ──
  async function deleteSubscriber(id: string) {
    setError(null);
    const { error } = await supabase.from("subscribers").delete().eq("id", id);
    if (error) { setError("Odhlášení odběratele selhalo: " + error.message); return; }
    setSubscribers((prev) => prev.filter((x) => x.id !== id));
  }
  function copyEmails() {
    const text = subscribers.map((s) => s.email).join(", ");
    if (navigator.clipboard) navigator.clipboard.writeText(text);
  }

  useEffect(() => {
    if (admin) loadData();
  }, [admin, loadData]);

  // ── Stavy přístupu ──
  if (checking) {
    return <Centered>Načítám…</Centered>;
  }
  if (!user) {
    return (
      <Centered>
        <p className="mb-4">Tahle stránka je jen pro administrátora.</p>
        <Link href="/ucet" className="btn-primary">Přihlásit se</Link>
      </Centered>
    );
  }
  if (!admin) {
    return (
      <Centered>
        <p className="mb-2 font-semibold text-brand-dark">Nemáš oprávnění 🙈</p>
        <p className="text-sm text-gray-500">
          Přihlášený účet ({user.email}) není administrátor.
        </p>
      </Centered>
    );
  }

  // ── Finance (z deníku + tržby z rezervací) ──
  // Do příjmů se počítají jen proběhlé lekce a storno poplatky (ne čekající/zrušené).
  const bookingsRevenue = bookings
    .filter((b) => b.status === "completed" || b.status === "no_show")
    .reduce((s, b) => s + (b.price_kc ?? 0), 0);
  const incomeByCat: Record<string, number> = {};
  finEntries.filter((e) => e.kind === "income").forEach((e) => { incomeByCat[e.category] = (incomeByCat[e.category] ?? 0) + Number(e.amount_kc); });
  if (bookingsRevenue > 0) incomeByCat["Rezervace"] = (incomeByCat["Rezervace"] ?? 0) + bookingsRevenue;
  const expenseByCat: Record<string, number> = {};
  finEntries.filter((e) => e.kind === "expense").forEach((e) => { expenseByCat[e.category] = (expenseByCat[e.category] ?? 0) + Number(e.amount_kc); });
  const totalEarned = Object.values(incomeByCat).reduce((a, b) => a + b, 0);
  const totalSpent = Object.values(expenseByCat).reduce((a, b) => a + b, 0);
  const profit = totalEarned - totalSpent;
  const FIN_COLORS = ["#1976FF", "#7c3aed", "#f59e0b", "#10b981", "#ef4444", "#06b6d4", "#ec4899", "#64748b"];
  const incomeSlices = Object.entries(incomeByCat).map(([label, value], i) => ({ label, value, color: FIN_COLORS[i % FIN_COLORS.length] }));
  const expenseSlices = Object.entries(expenseByCat).map(([label, value], i) => ({ label, value, color: FIN_COLORS[i % FIN_COLORS.length] }));
  let topMembership = "—"; let topMembershipVal = 0;
  for (const c of ["MEMBER", "VIP", "VIP+"]) { if ((incomeByCat[c] ?? 0) > topMembershipVal) { topMembershipVal = incomeByCat[c]; topMembership = c; } }
  const finIncomeCats = ["Pronájem garsonky", "MS GEM", "MEMBER", "VIP", "Kurz", "Jiné"];
  const finExpenseCats = ["Vybavení / pomůcky", "Nájem prostor", "Doprava / auto", "Telefon / internet", "Vzdělávání", "Marketing", "Účetní", "Pojištění", "Software (Cloudflare, Vercel…)", "Doména", "Jiné"];

  // Sdílený panel ručních příjmů/výdajů (finance_entries) – použit v Účetnictví i Celkem.
  const renderFinPanel = (inPer: (at: string) => boolean, periodLbl: string, opts?: { title?: string; subtitle?: string }) => {
    const rows = finEntries.filter((e) => inPer(String(e.at))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h3 className="mb-1 text-sm font-bold text-brand-dark">{opts?.title ?? "Ruční příjmy a výdaje"} <span className="font-normal text-gray-400">· pro daňovou evidenci</span></h3>
        <p className="mb-3 text-xs text-gray-500">{opts?.subtitle ?? "Příjmy mimo faktury (pronájem garsonky) a všechny výdaje. Datum = do kterého měsíce/roku položka spadne. Promítne se do Účetnictví i Celkem."}</p>
        <div className="flex flex-wrap items-end gap-2">
          <select value={finKind} onChange={(e) => { const k = e.target.value as "income" | "expense"; setFinKind(k); setFinCat(k === "income" ? finIncomeCats[0] : finExpenseCats[0]); }} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
            <option value="income">Příjem</option>
            <option value="expense">Výdaj</option>
          </select>
          <input list="shared-fin-cats" value={finCat} onChange={(e) => setFinCat(e.target.value)} placeholder="kategorie" className="w-44 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" />
          <datalist id="shared-fin-cats">{(finKind === "income" ? finIncomeCats : finExpenseCats).map((c) => <option key={c} value={c} />)}</datalist>
          <input value={finAmount} onChange={(e) => setFinAmount(e.target.value)} placeholder="Částka (Kč)" inputMode="decimal" className="w-28 rounded-lg border border-gray-200 px-3 py-2 text-sm" />
          <DatePicker value={finDate} onChange={setFinDate} placeholder="datum" />
          <input value={finNote} onChange={(e) => setFinNote(e.target.value)} placeholder="Poznámka (nepovinné)" className="min-w-[120px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" />
          <button type="button" onClick={saveFinance} className="btn-primary text-sm">{editFinId != null ? "Uložit změnu" : "Přidat"}</button>
          {editFinId != null && <button type="button" onClick={cancelEditFinance} className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-500 hover:bg-gray-50">Zrušit</button>}
        </div>
        {rows.length > 0 ? (
          <div className="mt-3 space-y-1">
            {rows.map((e) => (
              <div key={e.id} className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-xs ${editFinId === e.id ? "border-brand-blue bg-brand-light/40" : "border-gray-100"}`}>
                <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-bold ${e.kind === "income" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{e.kind === "income" ? "+" : "−"}</span>
                <span className="shrink-0 font-semibold text-brand-dark">{Math.round(Number(e.amount_kc)).toLocaleString("cs-CZ")} Kč</span>
                <span className="text-gray-500">{e.category}</span>
                {e.note && <span className="min-w-0 truncate text-gray-400">· {e.note}</span>}
                <span className="ml-auto shrink-0 text-gray-400">{new Date(e.at).toLocaleDateString("cs-CZ")}</span>
                <button type="button" onClick={() => startEditFinance(e)} className="shrink-0 font-semibold text-gray-400 hover:text-brand-blue" title="Upravit">✎</button>
                <button type="button" onClick={() => delFinance(e.id)} className="shrink-0 text-gray-300 hover:text-red-500" title="Smazat"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-gray-400">Za {periodLbl} zatím žádné ruční příjmy/výdaje.</p>
        )}
      </div>
    );
  };

  // ── Opakované lekce stálých klientů → konkrétní výskyty (pro kalendář i agendu) ──
  const recCancelSet = new Set(recCancels.map((c) => `${c.recurring_id}|${c.date}`));
  // Rozsah generování výskytů: od pondělí týdne s 1. 9. 2026 (žádné letní fantomy),
  // ale i minulé týdny v rozsahu navigace kalendáře (~20 týdnů zpět), až ~18 měsíců dopředu.
  const genStart = (() => {
    const m = new Date(); m.setHours(0, 0, 0, 0);
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7) - 7 * 20); // 20 týdnů zpět
    const floor = new Date(2026, 8, 1); floor.setHours(0, 0, 0, 0);
    floor.setDate(floor.getDate() - ((floor.getDay() + 6) % 7)); // pondělí týdne s 1. 9. 2026
    return m < floor ? floor : m;
  })();
  const genDays = 7 * 100;
  const recurringLessonRows: LessonRow[] = [];
  {
    const base = new Date(genStart); // pondělí tohoto týdne (ať je vidět i dřívější dny týdne)
    for (let i = 0; i < genDays; i++) { // ~18 měsíců dopředu (jako týdenní kalendář)
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const wd = d.getDay(); // 0=Ne … 6=So (stejně jako recurring.weekday)
      const key = d.toLocaleDateString("sv-SE"); // YYYY-MM-DD lokálně
      for (const r of recurring) {
        if (!r.active || r.weekday !== wd) continue;
        if (r.since && key < r.since) continue; // lekce platí až od „since" – žádné fantomy v minulosti
        if (r.until && key > r.until) continue; // po „until" (do kdy) už se lekce negeneruje
        if (isBreakDay(key)) continue; // volno/zavřeno – pravidelné lekce se nekonají
        if (recCancelSet.has(`${r.id}|${key}`)) continue;
        recurringLessonRows.push({
          id: `rec:${r.id}:${key}`,
          date: key,
          time: r.time,
          client_name: r.client_name || "Stálý klient",
          note: r.note,
          price_kc: r.price_kc,
          service_key: r.service_key,
          recurring: true,
        });
      }
    }
  }
  // Pravidelné bloky (MS GEM, kroužky…) → rozpad na celé hodiny výskytu (jen pro kalendář, nefakturuje se)
  const blockCancelSet = new Set(blockCancels.map((c) => `${c.block_id}|${c.date}`));
  const blockRows: LessonRow[] = [];
  {
    const base = new Date(genStart); // pondělí tohoto týdne
    for (let i = 0; i < genDays; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const wd = d.getDay();
      const key = d.toLocaleDateString("sv-SE");
      for (const b of blocks) {
        if (!b.active || b.weekday !== wd) continue;
        if (blockCancelSet.has(`${b.id}|${key}`)) continue;
        const sh = parseInt(b.start_time.slice(0, 2), 10);
        const em = parseInt(b.end_time.slice(3, 5), 10);
        const eh = parseInt(b.end_time.slice(0, 2), 10) - (em === 0 ? 1 : 0);
        for (let h = sh; h <= eh; h++) {
          blockRows.push({
            id: `blk:${b.id}:${key}:${h}`,
            date: key,
            time: `${String(h).padStart(2, "0")}:00`,
            client_name: b.label,
            note: null,
            price_kc: null,
            block: true,
          });
        }
      }
    }
  }
  const allLessons: LessonRow[] = [...lessons, ...recurringLessonRows, ...blockRows];

  // Reálná cena služby k danému dni (sleva klienta → cena platná k datu → ceník → fallback). Pro kalendář.
  const priceAt = (client: string, svc: string, date: string, fallback = 0): number => {
    const ov = clientPrices.find((p) => p.client_name === client && p.service_key === svc);
    if (ov) return ov.price;
    const cat = serviceCatalog.find((s) => s.key === svc);
    let price: number | null = cat && cat.price > 0 ? cat.price : null;
    for (const h of priceHistory.filter((p) => p.service_key === svc).sort((a, b) => a.from_date.localeCompare(b.from_date))) {
      if (h.from_date <= date) price = h.price; else break;
    }
    return price != null && price > 0 ? price : fallback;
  };

  // Bloky jako CELÉ boxy (start–end) pro proporční časovou osu
  const blockOccs: { id: string; date: string; start_time: string; end_time: string; label: string; category: string; cancelled?: boolean }[] = [];
  {
    const base = new Date(genStart); // pondělí tohoto týdne
    for (let i = 0; i < genDays; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const wd = d.getDay();
      const key = d.toLocaleDateString("sv-SE");
      for (const b of blocks) {
        if (!b.active || b.weekday !== wd) continue;
        // Zrušený výskyt necháme zobrazený jako „zrušeno" (nezmizí ze dne)
        const cancelled = blockCancelSet.has(`${b.id}|${key}`);
        blockOccs.push({ id: `blk:${b.id}:${key}`, date: key, start_time: b.start_time, end_time: b.end_time, label: b.label, category: b.category, cancelled });
      }
    }
  }
  // Klientské lekce (stálé + jednorázové) pro časovou osu – každá 60 min
  const timelineLessons: LessonRow[] = [...lessons, ...recurringLessonRows];
  // Jména do výběru klienta v kalendáři: kartotéka + stálí klienti + jednorázové lekce
  const clientNameOptions = Array.from(
    new Set(
      [
        ...clients.map((c) => c.name),
        ...recurring.map((r) => r.client_name),
        ...lessons.map((l) => l.client_name),
      ].filter((n): n is string => !!n && n.trim().length > 0)
    )
  ).sort((a, b) => a.localeCompare(b, "cs"));

  // Volné (otevřené) hodiny pro časovou osu: pevně otevřené (weekly is_free) + uvolněné od stálých klientů (omluvy)
  const openOccs: { date: string; time: string }[] = [];
  {
    const base = new Date(genStart);
    const freeWeekly = weekly.filter((w) => w.is_free);
    if (freeWeekly.length > 0) {
      for (let i = 0; i < genDays; i++) {
        const d = new Date(base);
        d.setDate(base.getDate() + i);
        const wd = d.getDay();
        const key = d.toLocaleDateString("sv-SE");
        for (const w of freeWeekly) if (w.weekday === wd) openOccs.push({ date: key, time: w.time });
      }
    }
    // Jednorázově otevřené hodiny (výjimky „volno" pro konkrétní datum)
    for (const o of overrides) if (o.status === "free") openOccs.push({ date: o.date, time: o.time });
    // Pozn.: uvolněné termíny po omluvě/zrušení už v adminu jako zelené „volno" NEukazujeme
    // (stačí, že lekce zmizí). Na veřejné rezervaci se nabízejí dál (open_times).
  }

  // Zrušené výskyty pravidelných lekcí (ne přesuny) – vidět na kalendáři jako „zrušeno" + nabídnout náhradu
  const cancelledOccs: { date: string; time: string; name: string; byClient: boolean; recId: string; lateBilled: boolean }[] = [];
  {
    const recById = new Map(recurring.map((r) => [r.id, r] as const));
    for (const c of recCancels) {
      if (c.moved) continue; // přesun není zrušení
      const r = recById.get(c.recurring_id);
      if (!r) continue;
      cancelledOccs.push({ date: c.date, time: r.time, name: r.client_name || "Klient", byClient: !!c.cancelled_by && c.cancelled_by !== user?.id, recId: c.recurring_id, lateBilled: !!c.billed });
    }
  }

  // Odtrénované hodiny (každá lekce/blok-hodina = 1 h) – tento týden a tento měsíc, do dneška včetně
  const hoursTodayKey = new Date().toLocaleDateString("sv-SE");
  const hoursNow = new Date(); hoursNow.setHours(0, 0, 0, 0);
  const hoursMonday = new Date(hoursNow); hoursMonday.setDate(hoursNow.getDate() - ((hoursNow.getDay() + 6) % 7));
  const hoursSunday = new Date(hoursMonday); hoursSunday.setDate(hoursMonday.getDate() + 6);
  const wkStartKey = hoursMonday.toLocaleDateString("sv-SE");
  const wkEndKey = hoursSunday.toLocaleDateString("sv-SE");
  const monthPrefix = hoursTodayKey.slice(0, 7);
  const HOURS_COUNT_FROM = "2026-09-01"; // odtrénované hodiny počítáme až od září
  function trainedHours(fromKey: string, toKey: string): number {
    const from = fromKey < HOURS_COUNT_FROM ? HOURS_COUNT_FROM : fromKey;
    let h = allLessons.filter((l) => l.date >= from && l.date <= toKey && l.date <= hoursTodayKey && !l.cancel_state).length;
    h += bookings.filter((b) => (b.status === "completed" || b.status === "no_show") && b.date >= from && b.date <= toKey).length;
    return h;
  }
  const weekHours = trainedHours(wkStartKey, wkEndKey);
  const monthHours = trainedHours(`${monthPrefix}-01`, `${monthPrefix}-31`);

  // ── Admin obsah ──
  return (
    <div className="bg-brand-light min-h-screen py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-widest uppercase text-brand-blue mb-2">
          Administrace
        </p>
        <h1 className="text-3xl font-semibold text-brand-dark mb-8">Správa</h1>

        {error && (
          <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {/* Záložky – 1. úroveň: hlavní skupiny */}
        <div className="mb-2 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 shadow-sm ring-1 ring-slate-200/70 sticky top-2 z-10">
          {ADMIN_GROUPS.map((g) => {
            const activeG = g.tabs.includes(tab);
            return (
              <button
                key={g.k}
                type="button"
                onClick={() => setTab(g.tabs[0])}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                  activeG ? `${g.active} shadow-sm` : "text-slate-600 hover:bg-white"
                }`}
              >
                <g.Icon className={`h-4 w-4 ${activeG ? "" : g.icon}`} strokeWidth={2} />
                {g.label}
              </button>
            );
          })}
        </div>

        {/* Záložky – 2. úroveň: podzáložky aktivní skupiny */}
        {(() => {
          const g = ADMIN_GROUPS.find((x) => x.tabs.includes(tab));
          if (!g || g.tabs.length <= 1) return <div className="mb-6" />;
          const subs = ADMIN_TABS.filter((t) => g.tabs.includes(t.k));
          return (
            <div className="mb-6 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200/70 w-fit max-w-full">
              {subs.map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setTab(t.k)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                    tab === t.k ? `${t.active} shadow-sm` : "text-slate-600 hover:bg-white"
                  }`}
                >
                  <t.Icon className={`h-4 w-4 ${tab === t.k ? "" : t.icon}`} strokeWidth={2} />
                  {t.label}
                </button>
              ))}
            </div>
          );
        })()}

        {tab === "zpravy" && (
        <section className="card p-6 mb-8">
          <div className="flex items-center gap-2 mb-1">
            <Send className="h-5 w-5 text-sky-600" />
            <h2 className="text-lg font-semibold text-brand-dark">Zprávy klientům</h2>
          </div>
          <p className="text-sm text-gray-500 mb-5">
            Klikni na klienta v seznamu — uvidíš jeho hotový mail (jméno, cena, tón) i komu jde, a můžeš ho u něj doladit. Společný text píšeš jednou v části „Zpráva". E-mail se bere automaticky z faktur. Odděleno od faktur.
          </p>

          {/* 1 · Příjemci – klikni na jméno → jeho hotový mail */}
          <div className="rounded-xl border border-slate-200 p-4 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                1 · Příjemci <span className="text-slate-400 normal-case font-normal">— vybráno {msgRecipients().length}. Klikni na jméno → jeho mail.</span>
              </span>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button type="button" onClick={() => setMsgTo(new Set(clients.filter((c) => emailOf(c)).map((c) => c.id)))} className="rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50">Všichni s e-mailem</button>
                <button type="button" onClick={() => setMsgTo(new Set(clients.filter((c) => emailOf(c) && c.tone === "ty").map((c) => c.id)))} className="rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50">Jen ty</button>
                <button type="button" onClick={() => setMsgTo(new Set(clients.filter((c) => emailOf(c) && c.tone !== "ty").map((c) => c.id)))} className="rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50">Jen vy</button>
                <button type="button" onClick={() => setMsgTo(new Set())} className="rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50">Zrušit výběr</button>
                <button type="button" onClick={loadMsgDelivery} disabled={msgDelivBusy} className="rounded-md border border-emerald-300 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">{msgDelivBusy ? "Načítám…" : "↻ Načíst doručení"}</button>
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 divide-y divide-slate-100">
              {clients.map((c) => {
                const mail = emailOf(c);
                const sel = msgTo.has(c.id);
                const tone = c.tone === "ty" ? "ty" : "vy";
                const open = msgOpenId === c.id;
                const edited = msgOverride[c.id] !== undefined;
                const text = edited ? msgOverride[c.id] : msgFill(c);
                const sentAt = msgSent[c.id];
                const sentFmt = sentAt ? new Date(sentAt).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
                const deliv = mail ? msgDelivery[mail.toLowerCase()] : undefined;
                return (
                  <div key={c.id}>
                    <div className={`flex flex-wrap items-center gap-2 px-3 py-2 text-sm ${mail ? "" : "opacity-60"} ${open ? "bg-sky-50" : ""}`}>
                      <input type="checkbox" checked={sel} disabled={!mail} onChange={() => setMsgTo((prev) => { const n = new Set(prev); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                      <button type="button" onClick={() => setMsgOpenId(open ? null : c.id)} className="flex items-center gap-2 min-w-[180px] flex-1 text-left">
                        <span className="font-medium text-slate-700">{c.name}</span>
                        <span className="text-xs text-slate-400">{mail || "bez e-mailu"}</span>
                      </button>
                      {sentFmt && <span title={`Odesláno ${sentFmt}`} className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">✓ odesláno {sentFmt}</span>}
                      {deliv?.bounced_at && <span title="E-mail se vrátil (nedoručen)" className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 whitespace-nowrap">⚠ nedoručeno</span>}
                      {!deliv?.bounced_at && deliv?.status === "complained" && <span title="Příjemce označil jako spam" className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 whitespace-nowrap">⚠ spam</span>}
                      {!deliv?.bounced_at && deliv?.delivered_at && <span title={`Doručeno ${new Date(deliv.delivered_at).toLocaleString("cs-CZ")}`} className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">✓✓ doručeno{deliv.opened_at ? " · 👁 otevřeno" : ""}</span>}
                      <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-xs">
                        <button type="button" onClick={() => setClientTone(c.id, "ty")} className={`px-2 py-0.5 font-semibold ${tone === "ty" ? "bg-sky-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}>ty</button>
                        <button type="button" onClick={() => setClientTone(c.id, "vy")} className={`px-2 py-0.5 font-semibold ${tone === "vy" ? "bg-sky-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}>vy</button>
                      </div>
                      <div className="inline-flex items-center gap-1">
                        <input type="number" inputMode="numeric" placeholder="cena" value={msgPrice[c.id] ?? ""} onChange={(e) => setMsgPrice((prev) => ({ ...prev, [c.id]: e.target.value }))} className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm" />
                        <span className="text-xs text-slate-400">Kč/h</span>
                      </div>
                      <button type="button" onClick={() => setMsgOpenId(open ? null : c.id)} className="text-slate-400 hover:text-slate-600 px-1">{open ? "▲" : "▼"}</button>
                    </div>
                    {open && (
                      <div className="bg-slate-50 px-3 py-3 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-2 mb-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-600">Komu:</span>
                          <input type="email" value={mail} onChange={(e) => setMsgEmailOverride((prev) => ({ ...prev, [c.id]: e.target.value }))} placeholder="e-mail příjemce" className={`min-w-[220px] flex-1 rounded-md border px-2 py-1 text-sm bg-white ${mail ? "border-slate-300" : "border-amber-300"}`} />
                          {msgEmailOverride[c.id] !== undefined && <button type="button" onClick={() => setMsgEmailOverride((prev) => { const n = { ...prev }; delete n[c.id]; return n; })} className="font-semibold text-slate-500 hover:underline">zpět z faktur</button>}
                          <span className="rounded-full bg-white px-2 py-0.5 border border-slate-200">{tone} · {(msgPrice[c.id] ?? "").trim() || "—"} Kč</span>
                          <label className="flex items-center gap-1 rounded-full bg-white px-2 py-0.5 border border-slate-200 cursor-pointer" title="Chodí i na kruháč → přidá větu o extra slevě 500 Kč">
                            <input type="checkbox" checked={isKruhac(c)} onChange={(e) => setMsgKruhac((prev) => ({ ...prev, [c.id]: e.target.checked }))} />
                            i kruháč (sleva 500)
                          </label>
                          {msgNeedsPrice(c) && !(msgPrice[c.id] ?? "").trim() && <span className="font-semibold text-amber-600">⚠ chybí cena</span>}
                        </div>
                        <div className="grid gap-3 lg:grid-cols-2">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-semibold text-slate-500">Text (upravitelný)</span>
                              {edited && <button type="button" onClick={() => setMsgOverride((prev) => { const n = { ...prev }; delete n[c.id]; return n; })} className="text-xs font-semibold text-slate-500 hover:underline">vrátit k šabloně</button>}
                            </div>
                            <textarea value={text} onChange={(e) => setMsgOverride((prev) => ({ ...prev, [c.id]: e.target.value }))} rows={22} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-500 mb-1">Náhled e-mailu (jak reálně přijde)</div>
                            <div className="overflow-hidden rounded-lg border border-slate-200">
                              <iframe title={`náhled-${c.id}`} srcDoc={msgEmailHtml(c)} className="w-full h-[560px] bg-white" />
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 space-y-2">
                          {msgStatus && (
                            <div className={`rounded-lg px-3 py-2 text-sm font-medium ${msgStatus.kind === "ok" ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : msgStatus.kind === "err" ? "border border-red-200 bg-red-50 text-red-700" : "border border-sky-200 bg-sky-50 text-sky-700"}`}>{msgStatus.text}</div>
                          )}
                          <div className="flex items-center gap-3">
                            <button type="button" disabled={msgBusy || !mail} onClick={() => sendMsgTo(c)} className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"><Send className="h-3.5 w-3.5" />{sentFmt ? `Poslat znovu ${c.name}` : `Poslat ${c.name}`}</button>
                            {sentFmt && <span className="text-xs font-semibold text-emerald-600">✓ naposledy odesláno {sentFmt}</span>}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Hromadně nastavit cenu označeným:</span>
              <input type="number" inputMode="numeric" placeholder="např. 1200" value={msgBulkPrice} onChange={(e) => setMsgBulkPrice(e.target.value)} className="w-28 rounded-md border border-slate-300 px-2 py-1 text-sm" />
              <button type="button" onClick={() => setMsgPrice((prev) => { const n = { ...prev }; msgRecipients().forEach((c) => { n[c.id] = msgBulkPrice.trim(); }); return n; })} className="rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-50">Použít na vybrané</button>
            </div>
          </div>

          {/* 2 · Zpráva */}
          <div className="rounded-xl border border-slate-200 p-4 mb-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">2 · Zpráva</div>
            <label className="block text-xs text-slate-500 mb-1">Předmět</label>
            <input value={msgSubject} onChange={(e) => setMsgSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm mb-3" />

            <div className="text-xs text-slate-500 mb-1">Vlož značku (dosadí se u každého po svém):</div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {MSG_VARS.map((v) => (
                <button key={v.token} type="button" onClick={() => insertMsgVar(v.token)} className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100">{v.label}</button>
              ))}
            </div>

            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Verze textu:</span>
              <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-xs">
                <button type="button" onClick={() => setMsgActive("ty")} className={`px-3 py-1 font-semibold ${msgActive === "ty" ? "bg-sky-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}>Tykání</button>
                <button type="button" onClick={() => setMsgActive("vy")} className={`px-3 py-1 font-semibold ${msgActive === "vy" ? "bg-sky-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}>Vykání</button>
              </div>
              <span className="text-xs text-slate-400">u každého klienta se vezme podle jeho tónu</span>
              <button type="button" onClick={() => { if (confirm("Obnovit výchozí text (tykání i vykání)? Tvoje ruční úpravy šablony se přepíšou.")) { setMsgBodyTy(MSG_DEFAULT_TY); setMsgBodyVy(MSG_DEFAULT_VY); } }} className="ml-auto text-xs font-semibold text-slate-500 hover:underline">Obnovit výchozí text</button>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Text (píšeš se značkami)</div>
                <textarea ref={taRef} value={msgActive === "vy" ? msgBodyVy : msgBodyTy} onChange={(e) => (msgActive === "vy" ? setMsgBodyVy(e.target.value) : setMsgBodyTy(e.target.value))} rows={22} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </div>
              {(() => {
                const sample = (msgOpenId && clients.find((c) => c.id === msgOpenId)) || msgRecipients()[0] || clients.find((c) => emailOf(c)) || clients[0];
                if (!sample) return <div className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-400">Náhled se ukáže, až budeš mít klienty.</div>;
                return (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">Náhled e-mailu <span className="font-normal text-slate-400">({msgActive === "vy" ? "vykání" : "tykání"}, vzor: {sample.name})</span></div>
                    <div className="overflow-hidden rounded-lg border border-slate-200">
                      <iframe title="náhled-šablony" srcDoc={msgEmailHtml(sample, msgActive)} className="w-full h-[560px] bg-white" />
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Služba ({"{sluzba}"})</label>
                <input value={msgSluzba} onChange={(e) => setMsgSluzba(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Cena pro nové ({"{cena_novi}"})</label>
                <input value={msgCenaNovi} onChange={(e) => setMsgCenaNovi(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Platnost ({"{platnost}"})</label>
                <input value={msgPlatnost} onChange={(e) => setMsgPlatnost(e.target.value)} placeholder="např. do 31. 3. 2027" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2 text-slate-600">
                <input type="checkbox" checked={msgHeader} onChange={(e) => setMsgHeader(e.target.checked)} />
                Hlavička s logem
              </label>
              {msgHeader && (
                <input value={msgHeaderTitle} onChange={(e) => setMsgHeaderTitle(e.target.value)} placeholder="Nadpis v hlavičce (prázdné = Mgr. Jan Schröffel)" className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              )}
            </div>
          </div>

          {/* Odeslat vše */}
          {msgStatus && (
            <div className={`mb-3 rounded-lg px-3 py-2 text-sm font-medium ${msgStatus.kind === "ok" ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : msgStatus.kind === "err" ? "border border-red-200 bg-red-50 text-red-700" : "border border-sky-200 bg-sky-50 text-sky-700"}`}>{msgStatus.text}</div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={msgBusy} onClick={sendAllMsg} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
              <Send className="h-4 w-4" />{msgBusy ? "Odesílám…" : `Odeslat vše (${msgRecipients().length})`}
            </button>
            <span className="text-xs text-slate-400">1 s prodleva mezi maily · opakování při chybě · výpis, co neprošlo</span>
          </div>
        </section>
        )}

        {tab === "videa" && (
        <section className="card p-6 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
            <h2 className="text-lg font-semibold text-brand-dark">
              Videa <span className="text-gray-400 font-normal">({videos.length})</span>
            </h2>
            <button
              type="button"
              onClick={importMockVideos}
              disabled={importing}
              className="text-xs font-semibold text-brand-blue hover:underline disabled:opacity-50"
            >
              {importing ? "Importuji…" : "Importovat ukázková videa"}
            </button>
          </div>
          <p className="text-sm text-gray-500 mb-5">
            Soubor nahraješ na Cloudflare Stream a sem vložíš jeho <strong>UID</strong>. Bez UID je
            video „bez přehrávače" – metadata ale fungují.
          </p>

          {videos.length > 0 && (
            <div className="space-y-2 mb-6">
              {videos.map((v) => {
                const t = normalizeTier(v.access_level);
                return (
                  <div key={v.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-dark truncate">
                        {v.title}
                        <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${TIER_STYLES[t].badge}`}>{TIER_STYLES[t].label}</span>
                        {!v.published && <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-[11px] text-gray-500">skryté</span>}
                        {!v.cf_uid && <span className="ml-2 text-[11px] font-medium text-amber-600">chybí Cloudflare UID</span>}
                      </p>
                      <p className="text-xs text-gray-400">{(v.body_parts ?? []).join(", ")}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => toggleVideoPublished(v.id, v.published)} className="text-xs font-semibold text-gray-400 hover:text-gray-600">
                        {v.published ? "Skrýt" : "Zveřejnit"}
                      </button>
                      <button type="button" onClick={() => deleteVideo(v.id)} className="text-xs font-semibold text-red-500 hover:text-red-700">Smazat</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={addVideo} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput label="Název *" value={viTitle} onChange={setViTitle} placeholder="Ranní mobilita" required />
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Úroveň přístupu</label>
              <select value={viAccess} onChange={(e) => setViAccess(e.target.value as AccessLevel)} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue">
                {ACCESS_OPTS.map((a) => <option key={a} value={a}>{TIER_STYLES[a].label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Obtížnost</label>
              <select value={viDiff} onChange={(e) => setViDiff(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue">
                {DIFF_OPTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <AdminInput label="Délka (vteřiny)" type="number" value={viDur} onChange={setViDur} placeholder="600" />
            <AdminInput label="Cloudflare UID (zatím nech prázdné)" value={viCf} onChange={setViCf} />
            <AdminInput label="Štítky (oddělené čárkou)" value={viTags} onChange={setViTags} placeholder="ráno, protažení" />

            <details className="sm:col-span-2 rounded-lg border border-gray-100 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-brand-blue">Podrobnější štítky (nepovinné) – část těla, systém, cíl, pomůcky, kontraindikace</summary>
              <div className="mt-3 space-y-3">
                <CheckGroup label="Část těla" options={FILTER_BODY} selected={viBody} onToggle={(v) => togArr(viBody, setViBody, v)} />
                <CheckGroup label="Systém" options={FILTER_SYSTEMS} selected={viSystems} onToggle={(v) => togArr(viSystems, setViSystems, v)} />
                <CheckGroup label="Co dům dá" options={FILTER_PROPS} selected={viProps} onToggle={(v) => togArr(viProps, setViProps, v)} />
                <CheckGroup label="Cíl" options={FILTER_GOALS} selected={viGoal} onToggle={(v) => togArr(viGoal, setViGoal, v)} />
                <CheckGroup label="Nevhodné pro (kontraindikace)" options={FILTER_SUITABILITY} selected={viUnsuitable} onToggle={(v) => togArr(viUnsuitable, setViUnsuitable, v)} />
              </div>
            </details>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
              <textarea value={viDesc} onChange={(e) => setViDesc(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">
                Upozornění / kontraindikace text{" "}
                {viUnsuitable.length > 0
                  ? <span className="text-red-600">(povinné – vybral jsi kontraindikace)</span>
                  : <span className="text-gray-400">(nepovinné)</span>}
              </label>
              <textarea value={viCaution} onChange={(e) => setViCaution(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary text-sm">Přidat video</button>
            </div>
          </form>
        </section>
        )}

        {tab === "vyzva" && (
        <section className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1">Měsíční výzva</h2>
          <p className="text-sm text-gray-500 mb-4">Krátká hravá výzva pro všechny. Zobrazí se každému v „Moje cesta".</p>
          {challenge && (
            <div className="mb-4 rounded-lg border border-amber-100 bg-amber-50 p-3">
              <p className="text-sm font-semibold text-brand-dark">Aktuální: {challenge.title}</p>
              {challenge.body && <p className="text-xs text-gray-600 mt-0.5">{challenge.body}</p>}
              <button type="button" onClick={clearChallenge} className="mt-2 text-xs font-semibold text-red-500 hover:text-red-700">Ukončit výzvu</button>
            </div>
          )}
          <form onSubmit={publishChallenge} className="grid grid-cols-1 gap-3">
            <AdminInput label="Název výzvy *" value={chTitle} onChange={setChTitle} placeholder="Týden bez výmluv 💪" required />
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
              <textarea value={chBody} onChange={(e) => setChBody(e.target.value)} rows={2} placeholder="Každý den 5 minut pohybu. Stačí málo, hlavně pravidelně!" className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>
            <AdminInput label="Video k výzvě – Cloudflare UID (nepovinné)" value={chVideo} onChange={setChVideo} placeholder="např. a1b2c3d4e5f6… (necháš prázdné = bez videa)" />
            <div><button type="submit" className="btn-primary text-sm">Zveřejnit výzvu</button></div>
          </form>
        </section>
        )}

        {tab === "live" && (
        <section className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1 inline-flex items-center gap-2">
            <Radio className="h-5 w-5 text-amber-600" /> LIVE streamy <span className="text-gray-400 font-normal">({streams.length})</span>
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Naplánuj živý přenos. Odkaz z YouTube/Vimeo se vloží jako přehrávač, jiný se otevře odkazem. Záznam je pro VIP dostupný týden po streamu.
          </p>

          {streams.length > 0 && (
            <div className="space-y-2 mb-6">
              {streams.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-brand-dark truncate">{s.title}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(s.starts_at).toLocaleString("cs-CZ")}{s.recording_url ? " · má záznam" : ""}
                    </p>
                  </div>
                  <button type="button" onClick={() => deleteStream(s.id)} className="shrink-0 text-xs font-semibold text-red-500 hover:text-red-700">Smazat</button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={addStream} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput label="Název *" value={stTitle} onChange={setStTitle} placeholder="Ranní mobilita živě" required />
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Datum a čas *</label>
              <input
                type="datetime-local"
                value={stWhen}
                onChange={(e) => setStWhen(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>
            <AdminInput label="Odkaz na živý přenos" value={stEmbed} onChange={setStEmbed} placeholder="https://youtube.com/live/..." />
            <AdminInput label="Odkaz na záznam (po skončení)" value={stRec} onChange={setStRec} placeholder="https://youtube.com/watch?v=..." />
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
              <textarea value={stDesc} onChange={(e) => setStDesc(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary text-sm">Přidat stream</button>
            </div>
          </form>
        </section>
        )}

        {tab === "dnes" && (
        <>
        {/* ── Odtrénované hodiny ── */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Odtrénováno tento týden</p>
            <p className="text-2xl font-bold text-brand-dark">{weekHours} h</p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Odtrénováno tento měsíc</p>
            <p className="text-2xl font-bold text-brand-dark">{monthHours} h</p>
          </div>
        </div>
        {/* ── Agenda: Co mě čeká ── */}
        <section className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1">Co mě čeká</h2>
          <p className="text-sm text-gray-500 mb-5">
            Tvoje lekce a rezervace klientů dopředu, den po dni. U rezervací můžeš rovnou potvrdit / označit proběhlé / zrušit.
          </p>
          {(() => {
            const todayKey = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD lokálně
            type AgendaItem = { date: string; time: string; who: string; what: string; kind: "lekce" | "rezervace" | "staly"; bookingId?: string; status?: string };
            const items: AgendaItem[] = [
              ...lessons.map((l) => ({ date: l.date, time: l.time, who: l.client_name || "Lekce", what: l.note || "vlastní lekce", kind: "lekce" as const })),
              ...recurringLessonRows.map((l) => ({ date: l.date, time: l.time, who: l.client_name, what: l.note || "pravidelná lekce", kind: "staly" as const })),
              ...bookings.filter((b) => b.status !== "cancelled" && b.status !== "no_show").map((b) => ({ date: b.date, time: b.time, who: b.contact_name, what: b.service_name, kind: "rezervace" as const, bookingId: b.id, status: b.status })),
            ]
              .filter((x) => x.date >= todayKey)
              .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
            if (items.length === 0) {
              return <p className="text-sm text-gray-400">Zatím nemáš nic naplánovaného. Přidej lekci v kalendáři níže, nebo počkej na rezervace klientů.</p>;
            }
            const byDay = new Map<string, AgendaItem[]>();
            for (const it of items.slice(0, 60)) {
              if (!byDay.has(it.date)) byDay.set(it.date, []);
              byDay.get(it.date)!.push(it);
            }
            return (
              <div className="space-y-4">
                {[...byDay.entries()].map(([date, dayItems]) => (
                  <div key={date}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1.5 capitalize">
                      {new Date(date + "T00:00:00").toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" })}
                    </p>
                    <div className="space-y-1.5">
                      {dayItems.map((it, i) => (
                        <div key={i} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs ${it.kind === "lekce" ? "bg-violet-50" : it.kind === "staly" ? "bg-teal-50" : "bg-brand-light"}`}>
                          <span className={`rounded px-1.5 py-0.5 font-bold text-white ${it.kind === "lekce" ? "bg-violet-600" : it.kind === "staly" ? "bg-teal-600" : "bg-brand-blue"}`}>{it.time}</span>
                          <span className="font-semibold text-brand-dark">{it.who}</span>
                          <span className="text-gray-500 truncate">· {it.what}</span>
                          {it.kind === "rezervace" && it.bookingId ? (
                            <span className="ml-auto flex items-center gap-1">
                              {it.status === "pending" && (
                                <button type="button" onClick={() => updateBookingStatus(it.bookingId!, "confirmed")} className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-700">Potvrdit</button>
                              )}
                              <button type="button" onClick={() => updateBookingStatus(it.bookingId!, "completed")} className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-700">Proběhla</button>
                              <button type="button" onClick={() => updateBookingStatus(it.bookingId!, "cancelled")} className="rounded border border-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 hover:bg-gray-50">Zrušit</button>
                            </span>
                          ) : (
                            <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${it.kind === "lekce" ? "bg-violet-100 text-violet-700" : "bg-teal-100 text-teal-700"}`}>{it.kind === "staly" ? "STÁLÝ KLIENT" : "jednorázová lekce"}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
        </>
        )}

        {tab === "rozvrh" && (
        <>
        {/* ── Můj rozvrh (týdenní časová osa) ── */}
        <section className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1">Můj rozvrh</h2>
          <p className="text-sm text-gray-500 mb-5">
            Celý týden na časové ose. Klikni do prázdného místa a přidej lekci. Pro veřejnost jsou <strong>volné</strong> jen hodiny, které se uvolní od stálých klientů (omluvy) a hodiny, které si otevřeš níže.
          </p>
          <WeekCalendar
            bookings={bookings}
            lessons={timelineLessons}
            priceAt={priceAt}
            blocks={blockOccs}
            open={openOccs}
            notes={lessonNotes}
            blockMembers={blockMembers}
            blockAttendance={blockAttendance}
            events={events}
            catColors={CAT_COLORS}
            clientNames={clientNameOptions}
            services={serviceCatalog.filter((s) => s.active).map((s) => ({ key: s.key, label: s.label }))}
            onSaveNote={saveLessonNote}
            onToggleAttendance={toggleAttendance}
            onAddMember={addBlockMemberNamed}
            paidRefs={paidRefs}
            onTogglePaid={togglePaid}
            onAddEvent={addEventFromCalendar}
            onDeleteEvent={deleteEvent}
            onAddLesson={addLesson}
            onAddRecurring={addRecurringFromCalendar}
            onDeleteLesson={deleteLesson}
            onCancelLesson={cancelLesson}
            onLateExcuseLesson={lateExcuseLesson}
            onRestoreLesson={restoreLesson}
            onMoveLesson={moveLesson}
            onCancelOccurrence={cancelOccurrence}
            onLateExcuseOccurrence={lateExcuseOccurrence}
            onMoveOccurrence={adminMoveOccurrence}
            onCancelBlock={cancelBlockOccurrence}
            onRestoreBlock={restoreBlockOccurrence}
            onRestoreOccurrence={restoreOccurrence}
            onOpenOnce={openOnce}
            onOpenWeekly={openWeekly}
            onCloseOpen={closeOpen}
            cancelled={cancelledOccs}
          />

        </section>

        {/* ── Stálí klienti: podzáložky Individuály / Skupinové lekce ── */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-brand-dark">Stálí klienti</h2>
          <div className="inline-flex rounded-lg bg-gray-100 p-0.5 text-sm">
            {([["individ", "Individuály"], ["skupiny", "Skupinové lekce"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setKlientTab(k)} className={`rounded-md px-3 py-1.5 font-semibold ${klientTab === k ? "bg-white text-brand-dark shadow-sm" : "text-gray-500"}`}>{l}</button>
            ))}
          </div>
        </div>

        {/* ── Volno / zavřeno (prázdniny) – vypne pravidelné lekce v rozsahu (platí na všechny) ── */}
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 mb-6 shadow-sm">
          <h3 className="text-sm font-semibold text-brand-dark mb-1">🌴 Volno / zavřeno</h3>
          <p className="text-xs text-gray-500 mb-3">
            Ve vybraných dnech se <strong>pravidelné lekce negenerují ani neúčtují</strong> (platí na všechny klienty). Když přesto někomu dáš hodinu, přidej ji na ten den jako <strong>jednorázovou</strong> – ta zůstane. Po koncovém dni se vše samo zase rozjede. <span className="text-gray-400">(Spusť recurring_breaks.sql.)</span>
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <label className="block text-[11px] text-gray-500 mb-0.5">Od</label>
              <DatePicker value={brkFrom} onChange={setBrkFrom} placeholder="od" />
            </div>
            <div className="w-40">
              <label className="block text-[11px] text-gray-500 mb-0.5">Do (včetně)</label>
              <DatePicker value={brkTo} onChange={setBrkTo} placeholder="stejné jako od" />
            </div>
            <div className="flex-1 min-w-[140px]">
              <label className="block text-[11px] text-gray-500 mb-0.5">Název (nepovinné)</label>
              <input value={brkLabel} onChange={(e) => setBrkLabel(e.target.value)} placeholder="např. Vánoce" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <button type="button" onClick={addBreak} disabled={!brkFrom} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
              Přidat volno
            </button>
          </div>
          {breaks.length > 0 && (
            <div className="mt-3 flex flex-col gap-1.5">
              {breaks.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-white px-3 py-1.5 text-sm">
                  <span className="text-brand-dark">
                    <span className="font-semibold">{fmtCzDate(b.start_date)} – {fmtCzDate(b.end_date)}</span>
                    {b.label && <span className="text-gray-500"> · {b.label}</span>}
                  </span>
                  <button type="button" onClick={() => deleteBreak(b.id)} className="text-xs font-semibold text-red-500 hover:text-red-700">Smazat</button>
                </div>
              ))}
            </div>
          )}
        </section>

        {klientTab === "individ" && (
        <section className="card p-6 mb-8">
          <p className="text-sm text-gray-500 mb-5">
            Kartotéka klientů a jejich pravidelné lekce <strong>1 na 1</strong>. Lekce automaticky obsazují termín a počítají se
            do Faktur. <span className="text-gray-400">(Spusť clients.sql a recurring.sql.)</span>
          </p>

          {/* Přidat klienta do kartotéky */}
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-3 mb-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] text-gray-500 mb-0.5">Jméno klienta</label>
              <input value={newClientName} onChange={(e) => setNewClientName(e.target.value)} placeholder="Jméno a příjmení" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] text-gray-500 mb-0.5">E-mail účtu (nepovinné)</label>
              <input value={newClientEmail} onChange={(e) => setNewClientEmail(e.target.value)} placeholder="aby se mohl sám omluvit" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <button type="button" onClick={addClient} disabled={!newClientName.trim()} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
              Přidat klienta
            </button>
          </div>

          {/* Seznam klientů */}
          {clients.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {clients.map((c) => {
                const recCount = recurring.filter((r) => r.client_name === c.name).length;
                return (
                  <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand-light px-3 py-1 text-xs font-medium text-brand-dark">
                    {c.name}
                    {c.email && <span className="text-gray-400">· účet</span>}
                    {recCount > 0 && <span className="font-semibold text-brand-blue">· {recCount}× týdně</span>}
                    <input
                      defaultValue={c.bill_group ?? ""}
                      onBlur={(e) => { if ((e.target.value.trim() || null) !== (c.bill_group ?? null)) updateClientGroup(c.id, e.target.value); }}
                      placeholder="rodina"
                      title="Fakturovat dohromady: zadej stejný název u obou (např. Kremsovi)"
                      className="w-16 rounded border border-gray-200 bg-white px-1 py-0.5 text-[11px] text-brand-dark placeholder:text-gray-300"
                    />
                    <button type="button" onClick={() => pickClientVideo(c)} disabled={vidUploading === c.id} title="Nahrát osobní video (galerie / kamera)" className="text-brand-blue hover:text-brand-dark disabled:opacity-40">{vidUploading === c.id ? "⏳" : "📹"}</button>
                    <button type="button" onClick={() => makeInvite(c)} disabled={inviteBusy === c.id} title="QR pozvánka (propojí účet + VIP)" className="text-brand-blue hover:text-brand-dark disabled:opacity-40">{inviteBusy === c.id ? "⏳" : "🔗"}</button>
                    <button type="button" onClick={() => deleteClient(c.id)} title="Smazat z kartotéky" className="text-gray-300 hover:text-red-500">×</button>
                  </span>
                );
              })}
            </div>
          )}
          {clients.length > 0 && (
            <p className="-mt-4 mb-6 text-[11px] text-gray-400">📹 = nahrát osobní video · 🔗 = QR pozvánka (klient se přes ni propojí s účtem a dostane VIP)</p>
          )}

          {/* QR pozvánka – modal */}
          {invite && mounted && createPortal(
            <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4" onClick={() => setInvite(null)}>
              <div className="my-8 w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-lg font-semibold text-brand-dark">Pozvánka pro {invite.name}</h3>
                <p className="mt-1 mb-4 text-xs text-gray-500">
                  Pošli klientovi QR nebo odkaz. Po přihlášení se mu účet propojí s kartou a dostane <strong>VIP napořád</strong>.
                </p>
                {invite.qr
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={invite.qr} alt="QR pozvánka" width={240} height={240} className="mx-auto h-60 w-60 rounded-xl border border-gray-100" />
                  : <p className="text-sm text-gray-400">QR se nepodařilo vytvořit, použij odkaz níže.</p>}
                <div className="mt-4 break-all rounded-lg bg-gray-50 px-3 py-2 text-left text-xs text-gray-600">{invite.url}</div>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={async () => { try { await navigator.clipboard.writeText(invite.url); setInviteCopied(true); } catch { setInviteCopied(false); } }}
                    className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                  >
                    {inviteCopied ? "Odkaz zkopírován ✓" : "Zkopírovat odkaz"}
                  </button>
                  <button type="button" onClick={() => setInvite(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-brand-dark hover:bg-gray-50">Zavřít</button>
                </div>
                <p className="mt-3 text-[11px] text-gray-400">Vygenerováním nové pozvánky se starý odkaz zneplatní.</p>
              </div>
            </div>,
            document.body
          )}

          {/* Pravidelné lekce */}
          <h3 className="text-sm font-semibold text-brand-dark mb-2">Pravidelné lekce</h3>
          {recurring.length > 0 && (
            <div className="space-y-2 mb-4">
              {recurring.map((r) => (
                <div key={r.id} className="rounded-lg border border-gray-100 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-brand-dark">
                      <span className="font-semibold">{["Ne", "Po", "Út", "St", "Čt", "Pá", "So"][r.weekday]}</span>
                      {" "}v {r.time} · <span className="font-medium">{r.client_name}</span>
                      {r.price_kc != null && <span className="text-gray-500"> · {r.price_kc} Kč</span>}
                      {r.since && <span className="text-gray-400"> · od {new Date(r.since + "T00:00:00").toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })}</span>}
                      {r.until && <span className="text-gray-400"> · do {new Date(r.until + "T00:00:00").toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <button type="button" onClick={() => { setEditRecId(editRecId === r.id ? null : r.id); setEdClient(r.client_name); setEdWeekday(String(r.weekday)); setEdTime(r.time); setEdPrice(r.price_kc != null ? String(r.price_kc) : ""); setEdSince(r.since ?? ""); setEdUntil(r.until ?? ""); }} className="text-xs font-semibold text-brand-blue hover:text-brand-dark">
                        {editRecId === r.id ? "Zavřít" : "Upravit"}
                      </button>
                      <button type="button" onClick={() => deleteRecurring(r.id)} className="text-xs font-semibold text-red-500 hover:text-red-700">
                        Smazat
                      </button>
                    </span>
                  </div>
                  {editRecId === r.id && (
                    <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-2.5">
                      <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Klient</label>
                        <input type="text" list="rec-edit-clients" value={edClient} onChange={(e) => setEdClient(e.target.value)} className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm" />
                        <datalist id="rec-edit-clients">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
                      </div>
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Den</label>
                        <select value={edWeekday} onChange={(e) => setEdWeekday(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                          {[["1", "Po"], ["2", "Út"], ["3", "St"], ["4", "Čt"], ["5", "Pá"], ["6", "So"], ["0", "Ne"]].map(([v, l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </div>
                      <div className="w-24">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Čas</label>
                        <input type="time" value={edTime} onChange={(e) => setEdTime(e.target.value)} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div className="w-20">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Cena Kč</label>
                        <input type="number" value={edPrice} onChange={(e) => setEdPrice(e.target.value)} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div className="w-36">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Účtovat od</label>
                        <DatePicker value={edSince} onChange={setEdSince} placeholder="od začátku" />
                      </div>
                      <div className="w-36">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Do kdy</label>
                        <DatePicker value={edUntil} onChange={setEdUntil} placeholder="bez konce" />
                      </div>
                      <button type="button" onClick={async () => { const p = edPrice.trim() === "" ? null : Number(edPrice); await updateRecurring(r.id, { client_name: edClient.trim() || r.client_name, weekday: Number(edWeekday), time: edTime, price_kc: Number.isFinite(p as number) ? p : null, since: edSince || null, until: edUntil || null }); setEditRecId(null); }} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90">
                        Uložit
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] text-gray-500 mb-0.5">Klient</label>
              <select value={recClient} onChange={(e) => setRecClient(e.target.value)} className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                <option value="">— vyber z kartotéky —</option>
                {clients.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Den</label>
              <select value={recWeekday} onChange={(e) => setRecWeekday(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                {[["1", "Po"], ["2", "Út"], ["3", "St"], ["4", "Čt"], ["5", "Pá"], ["6", "So"], ["0", "Ne"]].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label className="block text-[11px] text-gray-500 mb-0.5">Čas</label>
              <input type="time" value={recTime} onChange={(e) => setRecTime(e.target.value)} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div className="w-20">
              <label className="block text-[11px] text-gray-500 mb-0.5">Cena Kč</label>
              <input type="number" value={recPrice} onChange={(e) => setRecPrice(e.target.value)} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <button type="button" onClick={addRecurring} disabled={!recClient} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
              Přidat lekci
            </button>
          </div>
        </section>
        )}

        {/* ── Skupinové lekce: bloky + soupiska + docházka ── */}
        {klientTab === "skupiny" && (
        <section className="card p-6 mb-8">
          <p className="text-sm text-gray-500 mb-5">
            Skupinové/pravidelné bloky (MS GEM, kroužky, kruhák, příprava tenistů…). Zablokují termín v rozvrhu (nikdo si tam nezarezervuje) a ukážou se <span className="font-semibold text-slate-600">barevně jako blok</span>. Vyplň <strong>Cena/lekci</strong> a každý výskyt bloku se <strong>počítá do Faktur po měsících</strong> (bez ceny se nepočítá – např. MS GEM, který fakturuješ zvlášť). U každé skupiny si vyplň <strong>soupisku lidí</strong> (nemusí být členové webu) – <strong>docházku</strong> pak zapisuješ klikem na lekci v Rozvrhu a vidíš ji v Docházka → Po lekcích. <span className="text-gray-400">(Spusť recurring_blocks.sql, group_attendance.sql a block_price.sql.)</span>
          </p>

          {blocks.length > 0 && (
            <div className="space-y-3 mb-4">
              {blocks.map((b) => {
                const roster = blockMembers.filter((m) => m.block_id === b.id).sort((x, y) => x.name.localeCompare(y.name, "cs"));
                return (
                <div key={b.id} className="rounded-lg border border-gray-100 p-3">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="rounded px-2 py-0.5 font-bold text-white" style={{ background: CAT_COLORS[b.category] || CAT_COLORS.jine }}>{["Ne", "Po", "Út", "St", "Čt", "Pá", "So"][b.weekday]}</span>
                    <span className="font-medium text-gray-500">{b.start_time}–{b.end_time}</span>
                    <span className="font-semibold text-brand-dark truncate">{b.label}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">{CAT_LABELS[b.category] || "Jiné"}</span>
                    <span className="ml-auto flex shrink-0 items-center gap-3">
                      <button type="button" onClick={() => { setEditBlockId(editBlockId === b.id ? null : b.id); setEbWeekday(String(b.weekday)); setEbStart(b.start_time); setEbEnd(b.end_time); setEbLabel(b.label); setEbCategory(b.category); setEbPrice(b.price_kc != null ? String(b.price_kc) : ""); setEbMode(b.bill_mode || "per_lesson"); }} className="text-xs font-semibold text-brand-blue hover:text-brand-dark">{editBlockId === b.id ? "Zavřít" : "Upravit"}</button>
                      <button type="button" onClick={() => deleteBlock(b.id)} className="text-xs font-semibold text-red-500 hover:text-red-700">Smazat blok</button>
                    </span>
                  </div>
                  {editBlockId === b.id && (
                    <div className="mt-2.5 flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-2.5">
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Den</label>
                        <select value={ebWeekday} onChange={(e) => setEbWeekday(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                          <option value="1">Po</option><option value="2">Út</option><option value="3">St</option><option value="4">Čt</option><option value="5">Pá</option><option value="6">So</option><option value="0">Ne</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Od</label>
                        <input type="time" value={ebStart} onChange={(e) => setEbStart(e.target.value)} className="rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Do</label>
                        <input type="time" value={ebEnd} onChange={(e) => setEbEnd(e.target.value)} className="rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Typ</label>
                        <select value={ebCategory} onChange={(e) => setEbCategory(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                          <option value="msgem">MS GEM</option>
                          <option value="tenis">Příprava tenistů</option>
                          <option value="skolka">Tenis s EMESKOU (MŠ)</option>
                          <option value="krouzek">Kroužek</option>
                          <option value="kruhac">Kruhový trénink</option>
                          <option value="jine">Jiné</option>
                        </select>
                      </div>
                      <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Název</label>
                        <input value={ebLabel} onChange={(e) => setEbLabel(e.target.value)} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div className="w-24">
                        <label className="block text-[11px] text-gray-500 mb-0.5">Cena/lekci</label>
                        <input type="number" value={ebPrice} onChange={(e) => setEbPrice(e.target.value)} placeholder="Kč" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-gray-500 mb-0.5">Účtování</label>
                        <select value={ebMode} onChange={(e) => setEbMode(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                          <option value="per_lesson">za každou lekci · celá soupiska (PPT)</option>
                          <option value="monthly">měsíčně, kdo přišel 1× (kruháč)</option>
                        </select>
                      </div>
                      <button type="button" onClick={() => updateBlock(b.id)} disabled={!ebLabel.trim()} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">Uložit</button>
                    </div>
                  )}
                  {/* Soupiska lidí ve skupině */}
                  <div className="mt-2.5 border-t border-gray-100 pt-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Soupiska ({roster.length})</p>
                    {roster.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {roster.map((m) => (
                          <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand-light px-2.5 py-1 text-xs font-medium text-brand-dark">
                            {m.name}
                            <button type="button" onClick={() => deleteBlockMember(m.id)} title="Odebrat ze skupiny" className="text-gray-300 hover:text-red-500">×</button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={newMemberName[b.id] || ""}
                        onChange={(e) => setNewMemberName((p) => ({ ...p, [b.id]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addBlockMember(b.id); } }}
                        placeholder="Jméno člověka do skupiny"
                        className="flex-1 min-w-[160px] rounded-md border border-gray-200 px-2 py-1.5 text-sm"
                      />
                      <button type="button" onClick={() => addBlockMember(b.id)} disabled={!(newMemberName[b.id] || "").trim()} className="rounded-md bg-brand-dark px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
                        + Přidat
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-3">
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Den</label>
              <select value={blkWeekday} onChange={(e) => setBlkWeekday(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                <option value="1">Po</option><option value="2">Út</option><option value="3">St</option><option value="4">Čt</option><option value="5">Pá</option><option value="6">So</option><option value="0">Ne</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Od</label>
              <input type="time" value={blkStart} onChange={(e) => setBlkStart(e.target.value)} className="rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Do</label>
              <input type="time" value={blkEnd} onChange={(e) => setBlkEnd(e.target.value)} className="rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Typ</label>
              <select value={blkCategory} onChange={(e) => setBlkCategory(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                <option value="msgem">MS GEM</option>
                <option value="tenis">Příprava tenistů</option>
                <option value="skolka">Tenis s EMESKOU (MŠ)</option>
                <option value="krouzek">Kroužek</option>
                <option value="kruhac">Kruhový trénink</option>
                <option value="jine">Jiné</option>
              </select>
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] text-gray-500 mb-0.5">Název</label>
              <input value={blkLabel} onChange={(e) => setBlkLabel(e.target.value)} placeholder="MS GEM – tenisová akademie" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div className="w-24">
              <label className="block text-[11px] text-gray-500 mb-0.5">Cena/lekci</label>
              <input type="number" value={blkPrice} onChange={(e) => setBlkPrice(e.target.value)} placeholder="Kč" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-0.5">Účtování</label>
              <select value={blkMode} onChange={(e) => setBlkMode(e.target.value)} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm">
                <option value="per_lesson">za každou lekci · celá soupiska (PPT)</option>
                <option value="monthly">měsíčně, kdo přišel 1× (kruháč)</option>
              </select>
            </div>
            <button type="button" onClick={addBlock} disabled={!blkLabel.trim()} className="rounded-md bg-slate-700 px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
              Přidat blok
            </button>
          </div>
        </section>
        )}


        {/* ── Měsíční přehled / výjimky (sbaleno) ── */}
        <details className="card p-6 mb-8">
          <summary className="cursor-pointer text-lg font-semibold text-brand-dark">Měsíční přehled <span className="text-xs font-normal text-gray-400">· rozbalit</span></summary>
          <p className="text-sm text-gray-500 mb-5 mt-2">
            Celý měsíc na jednom místě (volno i výjimky pro konkrétní den).
          </p>
          <MonthCalendar
            weekly={weekly}
            overrides={overrides}
            events={events}
            bookings={bookings}
            lessons={allLessons}
            clientNames={clientNameOptions}
            onSetOverride={setOverrideAt}
            onResetOverride={resetOverrideAt}
            onAddLesson={addLesson}
            onAddRecurring={addRecurringFromCalendar}
            onDeleteLesson={deleteLesson}
          />
        </details>

        {/* ── Akce / workshopy (sbaleno) ── */}
        <details className="card p-6 mb-8">
          <summary className="cursor-pointer text-lg font-semibold text-brand-dark">
            Akce a workshopy <span className="text-gray-400 font-normal">({events.length}) · rozbalit</span>
          </summary>
          <p className="text-sm text-gray-500 mb-5 mt-2">
            Zobrazí se v kalendáři oranžovým puntíkem.
          </p>

          {/* Seznam */}
          {events.length > 0 && (
            <div className="space-y-2 mb-6">
              {events.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-brand-dark truncate">
                      <span className="capitalize">{fmtDateCs(ev.date)}</span> · {ev.title}
                    </p>
                    <p className="text-xs text-gray-500">
                      {ev.kind}{ev.time ? ` · ${ev.time}` : ""}{ev.location ? ` · ${ev.location}` : ""}
                      {ev.price_kc != null ? ` · ${ev.price_kc === 0 ? "zdarma" : ev.price_kc + " Kč"}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteEvent(ev.id)}
                    className="shrink-0 text-xs font-semibold text-red-500 hover:text-red-700"
                  >
                    Smazat
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Přidat akci */}
          <form onSubmit={addEvent} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput label="Datum *" type="date" value={evDate} onChange={setEvDate} required />
            <AdminInput label="Název *" value={evTitle} onChange={setEvTitle} placeholder="Workshop: Zdravá záda" required />
            <AdminInput label="Typ" value={evKind} onChange={setEvKind} placeholder="Workshop / Seminář / Akce" />
            <AdminInput label="Čas" value={evTime} onChange={setEvTime} placeholder="10:00–13:00" />
            <AdminInput label="Místo" value={evLocation} onChange={setEvLocation} placeholder="Dobřichovice" />
            <AdminInput label="Cena (Kč, 0 = zdarma)" type="number" value={evPrice} onChange={setEvPrice} placeholder="890" />
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
              <textarea
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm resize-none"
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary text-sm">Přidat akci</button>
            </div>
          </form>
        </details>

        </>
        )}

        {tab === "clenove" && (
        <section className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1">
            Členové <span className="text-gray-400 font-normal">({members.length})</span>
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Přiřaď úroveň členství. Změna se projeví ihned a uživateli odemkne obsah.
          </p>

          {/* Dárkové kódy */}
          <div className="mb-6 rounded-xl border border-rose-100 bg-rose-50/40 p-4">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-rose-500" strokeWidth={2} />
              <p className="text-sm font-semibold text-brand-dark">Dárkový kód</p>
            </div>
            <p className="mt-0.5 text-xs text-gray-500">Vygeneruj kód, který si obdarovaný uplatní ve svém účtu (Moje cesta → „Máš dárkový kód?").</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select value={giftTier} onChange={(e) => setGiftTier(e.target.value)} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue">
                <option value="member">MEMBER</option>
                <option value="vip">VIP</option>
                <option value="vip_plus">VIP+</option>
              </select>
              <div className="inline-flex items-center gap-1.5 text-sm text-gray-500">
                <input type="number" min={1} max={24} value={giftMonths} onChange={(e) => setGiftMonths(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} className="w-16 rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                měsíců
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-500" title="Započítat do tržeb (odškrtni u promo kódu zdarma)">
                <input type="checkbox" checked={giftPaid} onChange={(e) => setGiftPaid(e.target.checked)} className="h-4 w-4 rounded border-gray-300 text-brand-blue focus:ring-brand-blue" />
                tržba
              </label>
              <button onClick={genGift} className="btn-primary text-sm">Vygenerovat kód</button>
            </div>
            {lastGift && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="select-all rounded-lg bg-white px-3 py-1.5 font-mono text-base font-bold tracking-widest text-brand-dark ring-1 ring-gray-200">{lastGift}</span>
                <button onClick={() => navigator.clipboard?.writeText(lastGift)} className="text-xs font-semibold text-brand-blue hover:underline">Zkopírovat</button>
                <span className="text-xs text-gray-400">— pošli tenhle kód obdarovanému</span>
              </div>
            )}
            {giftCodes.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-gray-500">Všechny kódy ({giftCodes.length})</summary>
                <div className="mt-2 space-y-1">
                  {giftCodes.map((g) => (
                    <div key={g.code} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs ring-1 ring-gray-100">
                      <span className="font-mono font-semibold text-brand-dark">{g.code}</span>
                      <span className="text-gray-500">{g.tier.toUpperCase()} · {g.months} měs.</span>
                      <span className={g.redeemed ? "font-semibold text-emerald-600" : "text-gray-400"}>{g.redeemed ? "uplatněn" : "volný"}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>

          {members.length === 0 ? (
            <p className="text-sm text-gray-400">Zatím žádní registrovaní uživatelé.</p>
          ) : (
            <div className="space-y-2">
              {members.map((m) => {
                const t = normalizeTier(m.tier);
                const fmtD = (s: string | null) =>
                  s ? new Date(s).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" }) : "—";
                const daysLeft = m.tier_until
                  ? Math.ceil((new Date(m.tier_until).getTime() - Date.now()) / 86400000)
                  : null;
                const paid = t !== "FREE";
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-100 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-dark truncate">
                        {m.full_name || m.email || "—"}
                      </p>
                      {m.full_name && m.email && (
                        <p className="text-xs text-gray-500 truncate">{m.email}</p>
                      )}
                      {paid && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                          <span>Získáno: <strong className="text-brand-dark">{fmtD(m.tier_since)}</strong></span>
                          <span>
                            Končí: <strong className="text-brand-dark">{fmtD(m.tier_until)}</strong>
                            {daysLeft != null && (
                              <span className={daysLeft < 0 ? "text-red-500" : "text-gray-400"}>
                                {" "}({daysLeft >= 0 ? `zbývá ${daysLeft} dní` : "vypršelo"})
                              </span>
                            )}
                          </span>
                          {(m.bonus_days ?? 0) > 0 && (
                            <span className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 font-bold text-amber-700">
                              bonus +{m.bonus_days} dní
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${TIER_STYLES[t].badge}`}
                        >
                          {TIER_STYLES[t].label}
                        </span>
                        <select
                          value={t}
                          onChange={(e) => setMemberTier(m.id, e.target.value as UserTier)}
                          className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue"
                        >
                          <option value="FREE">FREE</option>
                          <option value="MEMBER">MEMBER</option>
                          <option value="VIP">VIP</option>
                          <option value="VIP_PLUS">VIP+</option>
                        </select>
                      </div>
                      <AddDays onAdd={(tierDb, days, logIncome) => addDays(m.id, tierDb, days, logIncome)} />
                      <button
                        onClick={() => startKick(m.id)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-500 hover:text-red-700"
                      >
                        <UserX className="h-3.5 w-3.5" /> Vyhodit
                      </button>
                    </div>
                    {kickId === m.id && (
                      <div className="w-full rounded-lg border border-red-200 bg-red-50/60 p-3">
                        <p className="text-sm font-semibold text-red-700">Vyhodit člena z webu</p>
                        <p className="mt-0.5 text-xs text-gray-600">
                          Trvale a nevratně smaže účet i všechna data tohoto člena. Pro potvrzení opiš kód:
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="select-all rounded-md bg-white px-3 py-1.5 font-mono text-base font-bold tracking-[0.3em] text-brand-dark ring-1 ring-gray-200">
                            {kickCode}
                          </span>
                          <input
                            value={kickInput}
                            onChange={(e) => setKickInput(e.target.value.toUpperCase())}
                            placeholder="Opiš kód"
                            maxLength={6}
                            className="w-32 rounded-lg border border-red-200 px-3 py-2 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-red-400"
                          />
                          <button
                            onClick={() => confirmKick(m.id)}
                            disabled={kickBusy || kickInput !== kickCode}
                            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <UserX className="h-4 w-4" /> {kickBusy ? "Vyhazuji…" : "Vyhodit natrvalo"}
                          </button>
                          <button onClick={cancelKick} className="text-sm font-semibold text-gray-500 hover:text-brand-dark">
                            Zrušit
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
        )}

        {tab === "rezervace" && (() => {
          // Zrušené včas se neukazují. Podzáložky: aktivní / proběhlé / propadlé.
          const shown = bookings.filter((b) =>
            bookView === "aktivni" ? (b.status === "pending" || b.status === "confirmed")
            : bookView === "probehle" ? b.status === "completed"
            : b.status === "no_show"
          );
          return (
          <section className="card p-6">
            <h2 className="text-lg font-semibold text-brand-dark mb-1">Rezervace</h2>
            <p className="text-sm text-gray-500 mb-4">Příchozí rezervace od klientů. Zrušené včas se nezobrazují.</p>

            <div className="mb-5 inline-flex rounded-lg bg-gray-100 p-1">
              {([["aktivni", "Aktivní"], ["probehle", "Proběhlé"], ["propadle", "Propadlé (storno)"]] as const).map(([k, l]) => {
                const cnt = bookings.filter((b) =>
                  k === "aktivni" ? (b.status === "pending" || b.status === "confirmed")
                  : k === "probehle" ? b.status === "completed"
                  : b.status === "no_show"
                ).length;
                return (
                  <button key={k} type="button" onClick={() => setBookView(k)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${bookView === k ? "bg-white shadow text-brand-dark" : "text-gray-500 hover:text-brand-dark"}`}>
                    {l} ({cnt})
                  </button>
                );
              })}
            </div>

          {shown.length === 0 ? (
            <p className="text-sm text-gray-400">Nic tu není.</p>
          ) : (
            <div className="space-y-3">
              {shown.map((b) => (
                <div key={b.id} className="rounded-xl border border-gray-100 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="font-semibold text-brand-dark">
                      {b.service_name} · <span className="capitalize">{fmtDateCs(b.date)}</span> v {b.time}
                    </span>
                    <span className="text-sm font-semibold text-brand-blue">{b.price_kc} Kč</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-gray-600">
                    <span>👤 {b.contact_name}</span>
                    <span>✉️ {b.contact_email}</span>
                    {b.contact_phone && <span>📞 {b.contact_phone}</span>}
                    <span>{b.mode === "online" ? "💻 Online" : "🏠 Osobně"}</span>
                    {b.municipality && (
                      <span className="sm:col-span-2">📍 {b.address}, {b.municipality}</span>
                    )}
                    {b.reason && (
                      <span className="sm:col-span-2 text-gray-500">„{b.reason}"</span>
                    )}
                    {(b.bill_name || b.bill_address || b.bill_ico) && (
                      <span className="sm:col-span-2 mt-1 rounded-md bg-gray-50 px-2 py-1.5 text-[11px] text-gray-600">
                        🧾 <strong>Fakturace:</strong> {b.bill_name}
                        {b.bill_address ? ` · ${b.bill_address.replace(/\s+/g, " ")}` : ""}
                        {b.bill_ico ? ` · IČO ${b.bill_ico}` : ""}
                        {b.bill_dic ? ` · DIČ ${b.bill_dic}` : ""}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusMeta(b.status).cls}`}>
                      {bookingStatusMeta(b.status).label}
                    </span>
                    {b.status !== "cancelled" && b.status !== "completed" && b.status !== "no_show" && (
                      <>
                        {b.status === "pending" && (
                          <button onClick={() => updateBookingStatus(b.id, "confirmed")} className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">Potvrdit</button>
                        )}
                        <button onClick={() => updateBookingStatus(b.id, "completed")} className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">Proběhla</button>
                        <button onClick={() => updateBookingStatus(b.id, "cancelled")} className="rounded-md border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50">Zrušit včas</button>
                        <button onClick={() => startStorno(b.id)} className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">Pozdní storno (poplatek)</button>
                      </>
                    )}
                    {(b.status === "cancelled" || b.status === "no_show" || b.status === "completed") && (
                      <button onClick={() => updateBookingStatus(b.id, "pending")} className="text-xs font-semibold text-gray-400 hover:text-brand-dark">↺ vrátit na čekající</button>
                    )}
                  </div>
                  {stornoId === b.id && (
                    <div className="mt-2 rounded-lg border border-red-200 bg-red-50/60 p-3">
                      <p className="text-sm font-semibold text-red-700">Pozdní storno – naúčtovat poplatek {b.price_kc} Kč</p>
                      <p className="mt-0.5 text-xs text-gray-600">Klient zrušil pozdě (&lt; 24 h) nebo nedorazil. Pro potvrzení opiš kód:</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="select-all rounded-md bg-white px-3 py-1.5 font-mono text-base font-bold tracking-[0.3em] text-brand-dark ring-1 ring-gray-200">{stornoCode}</span>
                        <input value={stornoInput} onChange={(e) => setStornoInput(e.target.value.toUpperCase())} placeholder="Opiš kód" maxLength={6} className="w-32 rounded-lg border border-red-200 px-3 py-2 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-red-400" />
                        <button onClick={() => confirmStorno(b.id)} disabled={stornoBusy || stornoInput !== stornoCode} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed">{stornoBusy ? "Účtuji…" : "Naúčtovat storno"}</button>
                        <button onClick={cancelStorno} className="text-sm font-semibold text-gray-500 hover:text-brand-dark">Zpět</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          </section>
          );
        })()}

        {tab === "dochazka" && (() => {
          const todayKey = new Date().toLocaleDateString("sv-SE");
          const dmY = Number(dochMonth.slice(0, 4)), dmM = Number(dochMonth.slice(5, 7));
          const lastDay = new Date(dmY, dmM, 0).getDate();
          const monthStart = `${dochMonth}-01`;
          const monthEnd = `${dochMonth}-${String(lastDay).padStart(2, "0")}`;
          const FLOOR = "2026-09-01"; // dřív se nic nepočítá
          // Omluvy (ne přesuny) a přesuny zvlášť – ať docházka sedí s kalendářem
          const cancelSet = new Set(recCancels.filter((c) => !c.moved && !c.billed).map((c) => `${c.recurring_id}|${c.date}`));
          const lateSet = new Set(recCancels.filter((c) => !c.moved && c.billed).map((c) => `${c.recurring_id}|${c.date}`)); // pozdě omluveno – NENÍ omluva, klient platí
          const movedSet = new Set(recCancels.filter((c) => c.moved).map((c) => `${c.recurring_id}|${c.date}`));
          type Att = { date: string; time: string; client: string; status: "probehla" | "omluva" | "no_show" | "zruseno" | "planovano" | "propadlo" };
          const items: Att[] = [];
          // Pravidelné lekce – CELÝ vybraný měsíc (přesně jako v kalendáři)
          for (const r of recurring) {
            if (!r.active) continue;
            // Lekce platí až od „since" klienta (ne zpětně); nejdřív ale od globálního FLOORu.
            const rStart = (r.since && r.since > FLOOR) ? r.since : FLOOR;
            const d = new Date(dmY, dmM - 1, 1); d.setHours(0, 0, 0, 0);
            const end = new Date(dmY, dmM - 1, lastDay); end.setHours(0, 0, 0, 0);
            while (d <= end) {
              if (d.getDay() === r.weekday) {
                const dk = d.toLocaleDateString("sv-SE");
                if (dk >= rStart && (!r.until || dk <= r.until) && !isBreakDay(dk)) {
                  if (movedSet.has(`${r.id}|${dk}`)) { /* přesunuto jinam – počítá se u nového termínu */ }
                  else if (lateSet.has(`${r.id}|${dk}`)) items.push({ date: dk, time: r.time, client: r.client_name || "—", status: "propadlo" });
                  else if (cancelSet.has(`${r.id}|${dk}`)) items.push({ date: dk, time: r.time, client: r.client_name || "—", status: "omluva" });
                  else items.push({ date: dk, time: r.time, client: r.client_name || "—", status: dk <= todayKey ? "probehla" : "planovano" });
                }
              }
              d.setDate(d.getDate() + 1);
            }
          }
          // Jednorázové lekce ve vybraném měsíci
          for (const l of lessons) {
            if (l.date >= monthStart && l.date <= monthEnd && l.date >= FLOOR) {
              const status: Att["status"] = l.cancel_state === "cancelled" ? "omluva" : l.cancel_state === "late" ? "propadlo" : (l.date <= todayKey ? "probehla" : "planovano");
              items.push({ date: l.date, time: l.time, client: l.client_name || "—", status });
            }
          }
          // Rezervace z webu ve vybraném měsíci
          for (const b of bookings) {
            if (b.date < monthStart || b.date > monthEnd || b.date < FLOOR) continue;
            const status: Att["status"] = b.status === "no_show" ? "no_show" : b.status === "cancelled" ? "zruseno" : (b.date <= todayKey ? "probehla" : "planovano");
            items.push({ date: b.date, time: b.time, client: b.contact_name || "—", status });
          }
          const STATUS: Record<Att["status"], { label: string; cls: string }> = {
            probehla: { label: "proběhla", cls: "bg-emerald-100 text-emerald-700" },
            planovano: { label: "naplánováno", cls: "bg-blue-100 text-blue-700" },
            omluva: { label: "omluvil se", cls: "bg-gray-100 text-gray-500" },
            no_show: { label: "nedostavil se", cls: "bg-red-100 text-red-600" },
            zruseno: { label: "zrušeno", cls: "bg-gray-100 text-gray-400" },
            propadlo: { label: "propadlo (platí)", cls: "bg-amber-100 text-amber-700" },
          };
          const monthItems = items;
          const byClient = new Map<string, Att[]>();
          for (const it of monthItems) { if (!byClient.has(it.client)) byClient.set(it.client, []); byClient.get(it.client)!.push(it); }
          // Doplň všechny klienty ze všech zdrojů (ať v seznamu nikdo nechybí, klidně s 0):
          // pravidelné lekce (i neaktivní), kartotéka, i jednorázové lekce za celé období.
          for (const r of recurring) { if (r.client_name && !byClient.has(r.client_name)) byClient.set(r.client_name, []); }
          for (const c of clients) { if (c.name && !byClient.has(c.name)) byClient.set(c.name, []); }
          for (const l of lessons) { if (l.client_name && !byClient.has(l.client_name)) byClient.set(l.client_name, []); }
          const clientsSorted = [...byClient.entries()].sort((a, b) => a[0].localeCompare(b[0], "cs"));
          const byDay = new Map<string, Att[]>();
          for (const it of monthItems) { if (!byDay.has(it.date)) byDay.set(it.date, []); byDay.get(it.date)!.push(it); }
          const daysSorted = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
          // SKUPINOVKY – docházka za vybraný měsíc (jen čtení, zrcadlo kalendáře)
          const blockLabel = (bid: string) => blocks.find((x) => x.id === bid)?.label || "Skupina";
          const blockTime = (bid: string) => blocks.find((x) => x.id === bid)?.start_time || "";
          const grpAtt = blockAttendance.filter((a) => a.date >= monthStart && a.date <= monthEnd);
          const grpByMember = new Map<string, { date: string; block: string }[]>();
          for (const a of grpAtt) { if (!grpByMember.has(a.name)) grpByMember.set(a.name, []); grpByMember.get(a.name)!.push({ date: a.date, block: blockLabel(a.block_id) }); }
          const grpMembersSorted = [...grpByMember.entries()].sort((a, b) => a[0].localeCompare(b[0], "cs"));
          const grpByDay = new Map<string, { name: string; block: string; time: string }[]>();
          for (const a of grpAtt) { if (!grpByDay.has(a.date)) grpByDay.set(a.date, []); grpByDay.get(a.date)!.push({ name: a.name, block: blockLabel(a.block_id), time: blockTime(a.block_id) }); }
          const grpDaysSorted = [...grpByDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
          // Popisek měsíce + posun
          const MON_CS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
          const dochMonthLabel = `${MON_CS[dmM - 1]} ${dmY}`;
          const shiftMonth = (delta: number) => {
            const d = new Date(dmY, dmM - 1 + delta, 1);
            setDochMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
          };
          return (
            <section className="card p-6 mb-8">
              <h2 className="text-lg font-semibold text-brand-dark mb-1">Docházka</h2>
              <p className="text-sm text-gray-500 mb-4">Souhrn vybraného měsíce – přesně podle kalendáře (proběhlé i naplánované lekce, omluvy). Peníze počítají Faktury.</p>
              {/* Velké záložky: Individuály / Skupinovky */}
              <div className="mb-3 inline-flex rounded-lg bg-gray-100 p-1 text-sm">
                {([["ind", "🧍 Individuály"], ["grp", "👥 Skupinovky"]] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => { setDochKind(k); if (k === "ind" && dochView === "lekce") setDochView("klienti"); }} className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${dochKind === k ? "bg-white text-brand-dark shadow-sm" : "text-gray-500 hover:text-brand-dark"}`}>{l}</button>
                ))}
              </div>
              {/* Podzáložky */}
              <div className="mb-5 inline-flex rounded-lg bg-gray-100 p-0.5 text-sm">
                {(dochKind === "grp"
                  ? [["klienti", "Po klientech"], ["dny", "Den po dni"], ["lekce", "Po lekcích"]]
                  : [["klienti", "Po klientech"], ["dny", "Den po dni"]]
                ).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setDochView(k as "klienti" | "dny" | "lekce")} className={`rounded-md px-3 py-1.5 font-semibold ${dochView === k ? "bg-white text-brand-dark shadow-sm" : "text-gray-500"}`}>{l}</button>
                ))}
              </div>

              {dochView !== "lekce" && (
                <div className="mb-5 flex items-center gap-2">
                  <button type="button" onClick={() => shiftMonth(-1)} className="rounded-lg border border-gray-200 px-2.5 py-1 text-sm text-brand-dark hover:bg-brand-light">←</button>
                  <span className="min-w-[120px] text-center text-sm font-semibold capitalize text-brand-dark">{dochMonthLabel}</span>
                  <button type="button" onClick={() => shiftMonth(1)} className="rounded-lg border border-gray-200 px-2.5 py-1 text-sm text-brand-dark hover:bg-brand-light">→</button>
                </div>
              )}

              {dochKind === "grp" && dochView === "klienti" ? (
                grpMembersSorted.length === 0 ? (
                  <p className="text-sm text-gray-400">V {dochMonthLabel} zatím žádná skupinová docházka.</p>
                ) : (
                  <div className="space-y-2">
                    {grpMembersSorted.map(([name, list]) => (
                      <details key={name} className="rounded-xl border border-gray-100">
                        <summary className="flex flex-wrap items-center gap-2 cursor-pointer px-4 py-2.5">
                          <span className="font-semibold text-brand-dark">{name}</span>
                          <span className="text-xs font-semibold text-emerald-600">{list.length}× byl</span>
                          <span className="ml-auto text-[11px] text-gray-400">{[...new Set(list.map((x) => x.block))].join(", ")}</span>
                        </summary>
                        <div className="divide-y divide-gray-50 border-t border-gray-100">
                          {[...list].sort((a, b) => b.date.localeCompare(a.date)).map((x, i) => (
                            <div key={i} className="flex items-center gap-2 px-4 py-2 text-sm">
                              <span className="w-40 shrink-0 capitalize text-gray-600">{fmtDateCs(x.date)}</span>
                              <span className="text-gray-500">{x.block}</span>
                              <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">přišel</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                )
              ) : dochKind === "grp" && dochView === "dny" ? (
                grpDaysSorted.length === 0 ? (
                  <p className="text-sm text-gray-400">V {dochMonthLabel} zatím žádná skupinová docházka.</p>
                ) : (
                  <div className="space-y-4">
                    {grpDaysSorted.map(([date, list]) => (
                      <div key={date}>
                        <p className="mb-1.5 text-xs font-semibold uppercase capitalize tracking-wide text-gray-400">{fmtDateCs(date)}</p>
                        <div className="space-y-1.5">
                          {Object.entries(list.reduce((m, x) => { (m[x.block] ||= []).push(x.name); return m; }, {} as Record<string, string[]>)).map(([block, names]) => (
                            <div key={block} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5 text-sm">
                              <span className="font-semibold text-brand-dark">{block}</span>
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">{names.length}×</span>
                              <span className="text-gray-600">{[...names].sort((a, b) => a.localeCompare(b, "cs")).join(", ")}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : dochView === "lekce" ? (
                (() => {
                  const MON = ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"];
                  if (blocks.length === 0) return <p className="text-sm text-gray-400">Nemáš žádné skupinové lekce. Založ je ve Stálí klienti → Skupinové lekce.</p>;
                  return (
                    <div className="space-y-5">
                      {blocks.map((bl) => {
                        const roster = blockMembers.filter((m) => m.block_id === bl.id).map((m) => m.name).sort((a, b) => a.localeCompare(b, "cs"));
                        const att = blockAttendance.filter((a) => a.block_id === bl.id);
                        const monthKeys = [...new Set(att.map((a) => a.date.slice(0, 7)))].sort();
                        const countFor = (name: string, mk: string) => att.filter((a) => a.name === name && a.date.slice(0, 7) === mk).length;
                        const totalFor = (name: string) => att.filter((a) => a.name === name).length;
                        return (
                          <div key={bl.id} className="rounded-xl border border-gray-100 p-4">
                            <div className="mb-2 flex items-center gap-2">
                              <span className="rounded px-2 py-0.5 text-xs font-bold text-white" style={{ background: CAT_COLORS[bl.category] || CAT_COLORS.jine }}>{["Ne", "Po", "Út", "St", "Čt", "Pá", "So"][bl.weekday]} {bl.start_time}</span>
                              <span className="font-semibold text-brand-dark">{bl.label}</span>
                            </div>
                            {roster.length === 0 ? (
                              <p className="text-xs text-gray-400">Zatím nikdo v soupisce.</p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="text-xs text-gray-400">
                                      <th className="py-1 pr-3 text-left font-medium">Kdo</th>
                                      {monthKeys.map((mk) => (
                                        <th key={mk} className="px-2 py-1 text-center font-medium">{MON[Number(mk.slice(5, 7)) - 1]}</th>
                                      ))}
                                      <th className="pl-3 py-1 text-center font-semibold text-brand-dark">Σ</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {roster.map((nm) => (
                                      <tr key={nm} className="border-t border-gray-50">
                                        <td className="py-1.5 pr-3 font-medium text-brand-dark">{nm}</td>
                                        {monthKeys.map((mk) => {
                                          const c = countFor(nm, mk);
                                          return <td key={mk} className={`px-2 py-1.5 text-center ${c > 0 ? "font-semibold text-emerald-600" : "text-gray-300"}`}>{c || "·"}</td>;
                                        })}
                                        <td className="pl-3 py-1.5 text-center font-bold text-brand-dark">{totalFor(nm)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                {monthKeys.length === 0 && <p className="mt-1 text-xs text-gray-400">Zatím žádná zapsaná docházka. Klikni na tuhle lekci v Rozvrhu a zaškrtni, kdo přišel.</p>}
                              </div>
                            )}
                            {att.length > 0 && (
                              <details className="mt-3">
                                <summary className="cursor-pointer text-xs font-semibold text-brand-blue hover:text-brand-dark">Po dnech – kdo kdy byl</summary>
                                <div className="mt-2 space-y-1.5">
                                  {[...new Set(att.map((a) => a.date))].sort((a, b) => b.localeCompare(a)).map((dt) => {
                                    const names = att.filter((a) => a.date === dt).map((a) => a.name).sort((x, y) => x.localeCompare(y, "cs"));
                                    return (
                                      <div key={dt} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5 text-sm">
                                        <span className="w-40 shrink-0 capitalize text-gray-600">{fmtDateCs(dt)}</span>
                                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">{names.length}×</span>
                                        <span className="text-brand-dark">{names.join(", ")}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </details>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : dochView === "klienti" ? (
                clientsSorted.length === 0 ? (
                <p className="text-sm text-gray-400">Zatím žádní stálí klienti.</p>
                ) : (
                <div className="space-y-3">
                  {clientsSorted.map(([client, list]) => {
                    const done = list.filter((x) => x.status === "probehla").length;
                    const plan = list.filter((x) => x.status === "planovano").length;
                    const oml = list.filter((x) => x.status === "omluva").length;
                    const ns = list.filter((x) => x.status === "no_show").length;
                    const prop = list.filter((x) => x.status === "propadlo").length;
                    const sorted = [...list].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
                    return (
                      <details key={client} className="rounded-xl border border-gray-100">
                        <summary className="flex flex-wrap items-center gap-2 cursor-pointer px-4 py-2.5">
                          <span className="font-semibold text-brand-dark">{client}</span>
                          <span className="text-xs text-emerald-600 font-semibold">{done}× proběhlo</span>
                          {plan > 0 && <span className="text-xs text-blue-600">· {plan}× naplánováno</span>}
                          {oml > 0 && <span className="text-xs text-gray-400">· {oml}× omluva</span>}
                          {prop > 0 && <span className="text-xs text-amber-600">· {prop}× propadlo (platí)</span>}
                          {ns > 0 && <span className="text-xs text-red-500">· {ns}× nedorazil</span>}
                        </summary>
                        <div className="divide-y divide-gray-50 border-t border-gray-100">
                          {sorted.map((it, i) => (
                            <div key={i} className="flex items-center gap-2 px-4 py-2 text-sm">
                              <span className="capitalize text-gray-600 w-40 shrink-0">{fmtDateCs(it.date)}</span>
                              <span className="text-gray-400 w-12 shrink-0">{it.time}</span>
                              <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS[it.status].cls}`}>{STATUS[it.status].label}</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                </div>
                )
              ) : monthItems.length === 0 ? (
                <p className="text-sm text-gray-400">V {dochMonthLabel} zatím žádné záznamy.</p>
              ) : (
                <div className="space-y-4">
                  {daysSorted.map(([date, list]) => (
                    <div key={date}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1.5 capitalize">{fmtDateCs(date)}</p>
                      <div className="space-y-1.5">
                        {[...list].sort((a, b) => a.time.localeCompare(b.time)).map((it, i) => (
                          <div key={i} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5 text-sm">
                            <span className="text-gray-400 w-12 shrink-0">{it.time}</span>
                            <span className="font-semibold text-brand-dark">{it.client}</span>
                            <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS[it.status].cls}`}>{STATUS[it.status].label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {tab === "ucetnictvi" && (() => {
          const selMonths = [...ucetMonths].sort();
          const monthSet = new Set(selMonths);
          const monthInv = invoices.filter((i) => monthSet.has(i.month)).sort((a, b) => (a.month === b.month ? a.number - b.number : a.month.localeCompare(b.month)));
          const live = monthInv.filter((i) => i.status !== "storno");
          const stornoCount = monthInv.length - live.length;
          const vyfakturovano = live.reduce((s, i) => s + i.amount, 0);
          const paidList = live.filter((i) => i.status === "paid");
          const zaplaceno = paidList.reduce((s, i) => s + i.amount, 0);
          const nezaplaceno = vyfakturovano - zaplaceno;
          const monthIncome = finEntries.filter((e) => e.kind === "income" && monthSet.has(String(e.at).slice(0, 7))).reduce((s, e) => s + Number(e.amount_kc), 0);
          const monthExpense = finEntries.filter((e) => e.kind === "expense" && monthSet.has(String(e.at).slice(0, 7))).reduce((s, e) => s + Number(e.amount_kc), 0);
          // Daňová evidence (hotovostní princip): příjem = zaplacené faktury + ruční příjmy mimo faktury; zisk = příjmy − výdaje
          const prijmyCelkem = zaplaceno + monthIncome;
          const zisk = prijmyCelkem - monthExpense;
          const periodFin = finEntries.filter((e) => monthSet.has(String(e.at).slice(0, 7)))
            .sort((a, b) => String(b.at).localeCompare(String(a.at)));
          // Pojistka proti dvojímu MS GEM: ruční příjem „MS GEM" + zároveň faktura paušálního plátce (Jirka) ve stejném měsíci
          const fixedPayerSet = new Set(billProfiles.filter((p) => p.monthly_fixed).map((p) => p.name));
          const msgemManual = periodFin.filter((e) => e.kind === "income" && /ms\s*gem/i.test(e.category));
          const msgemInvoiced = live.filter((i) => fixedPayerSet.has(i.payer_name));
          const dupWarn = msgemManual.length > 0 && msgemInvoiced.length > 0;
          const msgemManualSum = msgemManual.reduce((s, e) => s + Number(e.amount_kc), 0);
          const czk = (n: number) => n.toLocaleString("cs-CZ") + " Kč";
          const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
          // Popisek a název souboru podle výběru (1 měsíc / celý rok / více měsíců)
          const selYears = new Set(selMonths.map((m) => m.slice(0, 4)));
          const wholeYear = selYears.size === 1 && selMonths.length === 12;
          const periodLabel = selMonths.length === 0 ? "—"
            : selMonths.length === 1 ? `${MONTHS[Number(selMonths[0].slice(5, 7)) - 1]} ${selMonths[0].slice(0, 4)}`
            : wholeYear ? `rok ${selMonths[0].slice(0, 4)}`
            : `${selMonths.length} měsíců`;
          const fileSlug = selMonths.length === 1 ? selMonths[0] : wholeYear ? selMonths[0].slice(0, 4) : "vyber";
          const STLBL: Record<string, string> = { issued: "vystaveno", sent: "odeslano", paid: "zaplaceno", storno: "STORNOVANO" };
          const STBADGE: Record<string, { label: string; cls: string }> = {
            issued: { label: "vystaveno", cls: "bg-amber-100 text-amber-700" },
            sent: { label: "odesláno", cls: "bg-blue-100 text-blue-700" },
            paid: { label: "zaplaceno", cls: "bg-emerald-100 text-emerald-700" },
            storno: { label: "stornováno", cls: "bg-gray-200 text-gray-500" },
          };
          const exportCsv = () => {
            const head = ["Cislo", "Vystaveno", "Odberatel", "ICO", "Obdobi", "Castka Kc", "Stav", "Uhrazeno dne"];
            const body = monthInv.map((i) => [
              String(i.number), i.issued_on || "", i.bill_name || i.payer_name, i.ico || "", i.month,
              String(i.amount), STLBL[i.status] || i.status, i.paid_at ? i.paid_at.slice(0, 10) : "",
            ]);
            const csv = [head, ...body].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
            const blob = new Blob([String.fromCharCode(0xFEFF) + csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a"); a.href = url; a.download = `faktury-${fileSlug}.csv`; a.click(); URL.revokeObjectURL(url);
          };
          const printRegister = () => {
            const w = window.open("", "_blank"); if (!w) return;
            const perCol = selMonths.length > 1;
            const rows = monthInv.map((i) => `<tr style="${i.status === "storno" ? "color:#9ca3af;text-decoration:line-through" : ""}"><td>#${i.number}</td><td>${i.issued_on ? fmtCzDate(i.issued_on) : "—"}</td><td>${i.bill_name || i.payer_name}</td><td>${i.ico || "—"}</td>${perCol ? `<td>${i.month.slice(5, 7)}/${i.month.slice(0, 4)}</td>` : ""}<td style="text-align:right">${czk(i.amount)}</td><td>${i.status === "storno" ? "STORNO" : (STLBL[i.status] || i.status)}</td><td>${i.paid_at ? fmtCzDate(i.paid_at.slice(0, 10)) : "—"}</td></tr>`).join("");
            w.document.write(`<html><head><title>Faktury ${periodLabel}</title><style>body{font-family:Arial,sans-serif;color:#1f2937;padding:24px}h1{color:#062A6B;font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}th,td{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left}th{color:#6b7280;text-transform:uppercase;font-size:10px}</style></head><body><h1>POHYB DOMA — faktury za ${periodLabel}</h1><p style="font-size:12px;color:#374151">Vyfakturováno: <b>${czk(vyfakturovano)}</b> · Zaplaceno: <b>${czk(zaplaceno)}</b> · Nezaplaceno: <b>${czk(nezaplaceno)}</b> · Stornováno: <b>${stornoCount}×</b></p><table><thead><tr><th>Číslo</th><th>Vystaveno</th><th>Odběratel</th><th>IČO</th>${perCol ? "<th>Období</th>" : ""}<th style="text-align:right">Částka</th><th>Stav</th><th>Uhrazeno</th></tr></thead><tbody>${rows}</tbody></table><p style="margin-top:14px;font-size:10px;color:#9ca3af">Stornované faktury si drží číslo (žádné díry v číslování) — doložené jako zrušené doklady. Vygenerováno z pohybdoma.cz.</p></body></html>`);
            w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
          };
          // ── Hlídač obratu DPH ── vždy aktuální kalendářní rok, NEzávisle na výběru období nahoře.
          // Obrat ≈ uskutečněná plnění = vyfakturováno (nestornované) + ruční příjmy za daný rok.
          const obratYear = new Date().toISOString().slice(0, 4);
          const DPH_LIMIT = 2_000_000;      // překročení → plátce od 1. ledna příštího roku
          const DPH_LIMIT2 = 2_536_500;     // překročení → plátce hned (do 2. dne)
          const obratInvoices = invoices.filter((i) => i.status !== "storno" && i.month.slice(0, 4) === obratYear).reduce((s, i) => s + i.amount, 0);
          const obratManual = finEntries.filter((e) => e.kind === "income" && String(e.at).slice(0, 4) === obratYear).reduce((s, e) => s + Number(e.amount_kc), 0);
          const obrat = obratInvoices + obratManual;
          const obratPct = (obrat / DPH_LIMIT) * 100;
          const obratRemaining = DPH_LIMIT - obrat;
          const obratZone = obrat >= DPH_LIMIT
            ? { label: "PŘEKROČENO", border: "border-red-300", bg: "bg-red-50", text: "text-red-700", bar: "bg-red-500", badge: "bg-red-200 text-red-800" }
            : obratPct >= 80
            ? { label: "POZOR", border: "border-amber-300", bg: "bg-amber-50", text: "text-amber-700", bar: "bg-amber-500", badge: "bg-amber-200 text-amber-800" }
            : { label: "V KLIDU", border: "border-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700", bar: "bg-emerald-500", badge: "bg-emerald-200 text-emerald-800" };
          return (
            <div className="space-y-5">
              {/* Hlídač obratu DPH — hlavní pojistka proti nechtěnému plátcovství */}
              <div className={`rounded-2xl border p-4 shadow-sm ${obratZone.border} ${obratZone.bg}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                  <h3 className="text-sm font-bold text-brand-dark">🚦 Hlídač obratu DPH <span className="font-normal text-gray-400">· kalendářní rok {obratYear}</span></h3>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${obratZone.badge}`}>{obratZone.label}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`text-2xl font-extrabold ${obratZone.text}`}>{czk(obrat)}</span>
                  <span className="text-xs text-gray-400">z {czk(DPH_LIMIT)} (hranice plátcovství DPH)</span>
                </div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-gray-100">
                  <div className={`h-full rounded-full ${obratZone.bar} transition-all`} style={{ width: `${Math.max(2, Math.min(100, obratPct))}%` }} />
                </div>
                <div className="mt-2 text-xs font-semibold">
                  {obratRemaining > 0
                    ? <span className="text-gray-600">Zbývá <strong className={obratZone.text}>{czk(obratRemaining)}</strong> do hranice 2 mil. Kč.</span>
                    : obrat <= DPH_LIMIT2
                    ? <span className="text-red-700">Překročeno o {czk(obrat - DPH_LIMIT)} → plátcem DPH od 1. ledna {Number(obratYear) + 1}.</span>
                    : <span className="text-red-800">Překročena i horní hranice {czk(DPH_LIMIT2)} → plátcem DPH hned (do 2. dne).</span>}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-gray-400">
                  Počítám jako <strong>vyfakturováno (nestornované) + ruční příjmy</strong> za rok {obratYear} — tedy co jsi uskutečnil, ne co je zaplacené.
                  Pozor: <strong>pronájem bytu je osvobozený</strong> a do obratu pro DPH obvykle nepatří — pokud ho tu máš jako ruční příjem, reálný obrat je o něj nižší.
                  Hranice: <strong>{czk(DPH_LIMIT)}</strong>/rok → plátce od příštího ledna; <strong>{czk(DPH_LIMIT2)}</strong> → plátce hned. Finální posouzení nech na účetním.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-400">Období:</span>
                <MonthMultiPicker value={ucetMonths} onChange={setUcetMonths} />
                <span className="text-xs text-gray-400 capitalize">{periodLabel}</span>
                <div className="ml-auto flex gap-2">
                  <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1 rounded-lg border border-brand-dark px-3 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light" title="Tabulka faktur do Excelu">⬇ CSV (Excel)</button>
                  <button type="button" onClick={printRegister} className="inline-flex items-center gap-1 rounded-lg border border-brand-dark px-3 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light" title="Hezký přehled k tisku / uložení do PDF">🖨 Tisk / PDF</button>
                </div>
              </div>
              <h3 className="text-sm font-bold text-brand-dark">Faktury <span className="font-normal text-gray-400">· stav úhrad za {periodLabel}</span></h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { l: "Vyfakturováno", v: czk(vyfakturovano), sub: `${live.length}× faktura`, c: "text-brand-dark" },
                  { l: "Zaplaceno", v: czk(zaplaceno), sub: `${paidList.length}× zaplaceno`, c: "text-emerald-600" },
                  { l: "Nezaplaceno", v: czk(nezaplaceno), sub: `${live.length - paidList.length}× čeká`, c: "text-amber-600" },
                  { l: "Stornováno", v: `${stornoCount}×`, sub: "zrušené doklady", c: "text-gray-400" },
                ].map((c) => (
                  <div key={c.l} className="rounded-xl border border-gray-100 bg-white p-3 text-center shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{c.l}</div>
                    <div className={`mt-1 text-lg font-bold ${c.c}`}>{c.v}</div>
                    <div className="text-[11px] text-gray-400">{c.sub}</div>
                  </div>
                ))}
              </div>
              {/* Hospodaření za období = podklad pro daňovou evidenci (hotovostní princip) */}
              <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
                  <h3 className="text-sm font-bold text-brand-dark">Hospodaření za období <span className="font-normal text-gray-400">· podklad pro účetní</span></h3>
                  <span className="text-[11px] text-gray-400">příjem = co reálně přišlo (zaplaceno)</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-xl bg-emerald-50 p-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Zaplacené faktury</div><div className="mt-1 text-base font-bold text-emerald-700">{czk(zaplaceno)}</div></div>
                  <div className="rounded-xl bg-emerald-50 p-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">+ Ostatní příjmy</div><div className="mt-1 text-base font-bold text-emerald-700">{czk(monthIncome)}</div><div className="text-[10px] text-emerald-600">ruční (pronájem…)</div></div>
                  <div className="rounded-xl bg-emerald-100 p-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">= Příjmy celkem</div><div className="mt-1 text-base font-bold text-emerald-800">{czk(prijmyCelkem)}</div></div>
                  <div className="rounded-xl bg-red-50 p-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-wide text-red-700">− Výdaje</div><div className="mt-1 text-base font-bold text-red-700">{czk(monthExpense)}</div></div>
                  <div className="rounded-xl bg-brand-light p-3 text-center ring-1 ring-brand-blue/20"><div className="text-[11px] font-semibold uppercase tracking-wide text-brand-blue">= Zisk</div><div className="mt-1 text-lg font-extrabold text-brand-dark">{czk(zisk)}</div></div>
                </div>
                <p className="mt-3 text-[11px] text-gray-400">
                  Hotovostní princip (daňová evidence): do zisku jdou jen <strong>zaplacené</strong> faktury + ruční příjmy. Nezaplacené faktury ({czk(nezaplaceno)}) se nepočítají, dokud nejsou uhrazené.
                  <br />⚠ <strong>Ostatní příjmy</strong> zadávej jen pro peníze, které <strong>nejsou na faktuře</strong> (např. pronájem garsonky). Nepiš sem to, co už fakturuješ (individuály, MS GEM) — počítalo by se to dvakrát.
                </p>
              </div>

              {/* Pojistka: upozornění na možné dvojí počítání MS GEM */}
              {dupWarn && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                  <span className="text-base leading-none">⚠</span>
                  <div>
                    <strong>Možné dvojí počítání MS GEM.</strong> Ve vybraném období máš ruční příjem „MS GEM" ({czk(msgemManualSum)}) a zároveň fakturu paušálního plátce ({msgemInvoiced.map((i) => i.payer_name).join(", ")}). Pokud je to tytéž peníze, započítají se <strong>dvakrát</strong> — nech jen jedno (buď fakturu, nebo ruční příjem, ten druhý smaž níže).
                  </div>
                </div>
              )}

              {/* Ruční příjmy a výdaje pro účetní (pronájem, nákupy, provoz…) */}
              {renderFinPanel((at) => monthSet.has(String(at).slice(0, 7)), periodLabel)}
              {monthInv.length === 0 ? (
                <p className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">Za {periodLabel} nejsou žádné faktury.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wide text-gray-400">
                        <th className="p-2">Číslo</th><th className="p-2">Vystaveno</th><th className="p-2">Odběratel</th><th className="p-2">IČO</th>
                        {selMonths.length > 1 && <th className="p-2">Období</th>}
                        <th className="p-2 text-right">Částka</th><th className="p-2">Stav</th><th className="p-2">Uhrazeno</th><th className="p-2 text-right">Doklad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthInv.map((i) => {
                        const isStorno = i.status === "storno";
                        const b = STBADGE[i.status] ?? STBADGE.issued;
                        return (
                          <tr key={i.id} className={`border-b border-gray-100 ${isStorno ? "text-gray-400 line-through" : "text-gray-700"}`}>
                            <td className="p-2 font-semibold">#{i.number}</td>
                            <td className="p-2 whitespace-nowrap">{i.issued_on ? fmtCzDate(i.issued_on) : "—"}</td>
                            <td className="p-2">{i.bill_name || i.payer_name}</td>
                            <td className="p-2">{i.ico || "—"}</td>
                            {selMonths.length > 1 && <td className="p-2 whitespace-nowrap">{i.month ? `${i.month.slice(5, 7)}/${i.month.slice(0, 4)}` : "—"}</td>}
                            <td className="p-2 text-right font-semibold whitespace-nowrap">{czk(i.amount)}</td>
                            <td className="p-2 no-underline"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${b.cls}`}>{b.label}</span></td>
                            <td className="p-2 whitespace-nowrap">{i.paid_at ? fmtCzDate(i.paid_at.slice(0, 10)) : "—"}</td>
                            <td className="p-2 text-right whitespace-nowrap no-underline">
                              <a href={`/faktura/${i.token}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">náhled</a>
                              <span className="text-gray-300"> · </span>
                              <a href={`/api/faktura-pdf/${i.token}`} download={`faktura-${i.number}.pdf`} className="text-gray-500 hover:underline">PDF</a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-gray-400">💡 Stornované faktury si drží své číslo (žádné „díry" v číslování) — jsou doložené jako zrušené doklady. Účetní tak vidí kompletní řadu.</p>
            </div>
          );
        })()}

        {(tab === "faktury" || tab === "celkem") && (() => {
          // Lekce k vyúčtování: webové rezervace + vlastní lekce (obě s cenou).
          type Line = { date: string; time: string; client: string; what: string; amount: number; kind: "staly" | "lekce" | "web" | "blok" | "extra"; ref: string; svc: string; svcLabel: string; unit: string };
          // Ceník + individuální ceny: cena = sleva klienta → ceník → (fallback) cena u lekce/bloku.
          const catMap = new Map(serviceCatalog.map((s) => [s.key, s]));
          const ovMap = new Map(clientPrices.map((p) => [`${p.client_name}|${p.service_key}`, p.price]));
          // Změny ceny v čase – seřazené vzestupně podle data.
          const histBySvc = new Map<string, { from_date: string; price: number }[]>();
          for (const h of priceHistory) {
            if (!histBySvc.has(h.service_key)) histBySvc.set(h.service_key, []);
            histBySvc.get(h.service_key)!.push({ from_date: h.from_date, price: h.price });
          }
          for (const arr of histBySvc.values()) arr.sort((a, b) => a.from_date.localeCompare(b.from_date));
          // Ceníková cena platná k datu (poslední změna s from_date <= date, jinak základní cena).
          const catalogPriceAt = (svc: string, date: string): number | null => {
            const cat = catMap.get(svc);
            let price: number | null = cat && cat.price > 0 ? cat.price : null;
            for (const h of (histBySvc.get(svc) || [])) { if (h.from_date <= date) price = h.price; else break; }
            return price;
          };
          const priceFor = (client: string, svc: string, date: string, fallback: number): number => {
            const ov = ovMap.get(`${client}|${svc}`);
            if (ov != null) return ov;
            const p = catalogPriceAt(svc, date);
            if (p != null && p > 0) return p;
            return fallback;
          };
          const svcLabelOf = (svc: string, fallback: string) => catMap.get(svc)?.label || CAT_LABELS[svc] || fallback;
          const svcUnitOf = (svc: string) => catMap.get(svc)?.unit || "lekce";
          // Mimořádné položky (extra k člověku a měsíci)
          const extraLines: Line[] = extras.map((e) => ({ date: `${e.month}-01`, time: "", client: e.client, what: e.label, amount: e.amount_kc, kind: "extra" as const, ref: `extra:${e.id}`, svc: "jine", svcLabel: e.label, unit: "" }));
          // Proběhlé pravidelné lekce stálých klientů (posledních ~12 měsíců, mimo včas zrušené).
          // Pozdě omluvené (billed) se NEvyjímají → klient je platí (hodina mu propadá). Včasná zrušení a přesuny ano.
          const cancelSet = new Set(recCancels.filter((c) => !c.billed).map((c) => `${c.recurring_id}|${c.date}`));
          const lateBilledSet = new Set(recCancels.filter((c) => c.billed && !c.moved).map((c) => `${c.recurring_id}|${c.date}`)); // pozdě omluveno – fakturuje se, na faktuře dovětek „(propadlá)"
          const recLines: Line[] = [];
          {
            const today0 = new Date(); today0.setHours(0, 0, 0, 0);
            const start0 = new Date(today0); start0.setDate(start0.getDate() - 365);
            for (const r of recurring) {
              if (!r.active) continue;
              // Od kdy se lekce počítá: vlastní „since", nejdřív ale od 1. 9. 2026 (dřív se netrénovalo).
              const since = (r.since && r.since > "2026-09-01") ? r.since : "2026-09-01";
              const d = new Date(start0);
              while (d <= today0) {
                if (d.getDay() === r.weekday) {
                  const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                  if (dk >= since && (!r.until || dk <= r.until) && !isBreakDay(dk) && !cancelSet.has(`${r.id}|${dk}`)) {
                    const svc = r.service_key || "fitness";
                    const client = r.client_name || "Stálý klient";
                    const baseLabel = svcLabelOf(svc, "Pravidelná lekce");
                    const late = lateBilledSet.has(`${r.id}|${dk}`);
                    // „(propadlá)" jen ve viditelném textu faktury; svcLabel (kategorizace/analýzy) zůstává základní.
                    recLines.push({ date: dk, time: r.time, client, what: late ? `${baseLabel} (propadlá)` : baseLabel, amount: priceFor(client, svc, dk, r.price_kc ?? 0), kind: "staly", ref: `rec:${r.id}:${dk}`, svc, svcLabel: baseLabel, unit: svcUnitOf(svc) });
                  }
                }
                d.setDate(d.getDate() + 1);
              }
            }
          }
          // Skupinové bloky s cenou (kruháč, PPT…) – rozpočítané na KONKRÉTNÍ LIDI.
          //  Režim účtování řídí CENÍK dané služby (fallback: nastavení bloku).
          //  • per_lesson: každý ze soupisky platí KAŽDOU (nezrušenou) lekci, ať přišel nebo ne
          //  • monthly (kruháč, PPT): kdo byl aspoň 1× v měsíci (dle docházky), platí všechny lekce měsíce
          const blockLines: Line[] = [];
          {
            const today0 = new Date(); today0.setHours(0, 0, 0, 0);
            const start0 = new Date(today0); start0.setDate(start0.getDate() - 365);
            // Externí aktivity, které se NEÚČTUJÍ jednotlivým lidem: MS GEM a Tenis s EMESKOU (MŠ) jdou
            //  paušálem Jiřímu, kroužek (Beyblade) je externí. Nevstupují do faktur ani do upozornění.
            const EXTERNAL_BLOCK_CATS = new Set(["msgem", "skolka", "krouzek"]);
            for (const b of blocks) {
              if (!b.active) continue;
              if (EXTERNAL_BLOCK_CATS.has(b.category)) continue;
              const svc = b.category;
              const catLabel = svcLabelOf(svc, b.label);
              const unit = svcUnitOf(svc);
              const mode = catMap.get(svc)?.bill_mode || b.bill_mode;
              if (mode === "per_attendance") {
                // platí se přesně za návštěvy (dle docházky) × cena – pro toho, kdo chodí nepravidelně
                const att = blockAttendance.filter((a) => a.block_id === b.id && a.date >= "2026-09-01" && !blockCancelSet.has(`${b.id}|${a.date}`));
                for (const a of att) {
                  const price = priceFor(a.name, svc, a.date, b.price_kc ?? 0);
                  if (price <= 0) continue;
                  blockLines.push({ date: a.date, time: b.start_time, client: a.name, what: catLabel, amount: price, kind: "blok", ref: `blk:${b.id}:${a.date}:${a.name}`, svc, svcLabel: catLabel, unit });
                }
              } else if (mode === "monthly") {
                // kruháč: kdo v daném měsíci přišel aspoň 1× → platí VŠECHNY lekce toho měsíce (lekce × cena);
                //         kdo nepřišel vůbec → neplatí nic. Vypíše se po jednotlivých lekcích.
                const att = blockAttendance.filter((a) => a.block_id === b.id && a.date >= "2026-09-01");
                const months = new Set(att.map((a) => a.date.slice(0, 7)));
                for (const mk of months) {
                  const [yy, mm] = mk.split("-").map(Number);
                  const sessions: string[] = [];
                  const d = new Date(yy, mm - 1, 1); const end = new Date(yy, mm, 0);
                  while (d <= end) {
                    const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                    if (d.getDay() === b.weekday && dk >= "2026-09-01" && !blockCancelSet.has(`${b.id}|${dk}`)) sessions.push(dk);
                    d.setDate(d.getDate() + 1);
                  }
                  const people = new Set(att.filter((a) => a.date.slice(0, 7) === mk).map((a) => a.name));
                  for (const person of people) {
                    for (const dk of sessions) {
                      const price = priceFor(person, svc, dk, b.price_kc ?? 0);
                      if (price <= 0) continue;
                      blockLines.push({ date: dk, time: b.start_time, client: person, what: catLabel, amount: price, kind: "blok", ref: `blk:${b.id}:${dk}:${person}`, svc, svcLabel: catLabel, unit });
                    }
                  }
                }
              } else {
                // PPT: každý ze soupisky platí každou proběhlou (nezrušenou) lekci
                const roster = blockMembers.filter((m) => m.block_id === b.id).map((m) => m.name);
                if (roster.length === 0) continue;
                const d = new Date(start0);
                while (d <= today0) {
                  const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                  if (d.getDay() === b.weekday && dk >= "2026-09-01" && !blockCancelSet.has(`${b.id}|${dk}`)) {
                    for (const person of roster) {
                      const price = priceFor(person, svc, dk, b.price_kc ?? 0);
                      if (price <= 0) continue;
                      blockLines.push({ date: dk, time: b.start_time, client: person, what: catLabel, amount: price, kind: "blok", ref: `blk:${b.id}:${dk}:${person}`, svc, svcLabel: catLabel, unit });
                    }
                  }
                  d.setDate(d.getDate() + 1);
                }
              }
            }
          }
          const lessonLines: Line[] = [
            // Fakturuje se, co proběhlo, nebo pozdní storno (poplatek). Čekající/zrušené se nepočítají.
            ...bookings.filter((b) => b.status === "completed" || b.status === "no_show")
              .map((b) => ({ date: b.date, time: b.time, client: b.contact_name || "—", what: b.status === "no_show" ? `${b.service_name} (storno)` : b.service_name, amount: b.price_kc || 0, kind: "web" as const, ref: b.id, svc: "fitness", svcLabel: b.service_name || "Lekce", unit: "lekce" })),
            // Zrušené včas (cancel_state 'cancelled') se NEfakturují; pozdě omluvené ('late') ANO (propadlá).
            ...lessons.filter((l) => l.cancel_state !== "cancelled").map((l) => {
              const svc = l.service_key || "fitness";
              const client = l.client_name || "—";
              // Ručně zadaná cena u lekce má přednost (jednorázová/náhradní lekce). Prázdná = ceník/sleva.
              const amount = l.price_kc != null ? l.price_kc : priceFor(client, svc, l.date, 0);
              const baseLabel = svcLabelOf(svc, l.note || "Lekce");
              const late = l.cancel_state === "late";
              return { date: l.date, time: l.time, client, what: late ? `${baseLabel} (propadlá)` : baseLabel, amount, kind: "lekce" as const, ref: l.id, svc, svcLabel: baseLabel, unit: svcUnitOf(svc) };
            }),
            ...recLines,
            ...blockLines,
            ...extraLines,
          ];
          const monthLines = lessonLines.filter((x) => x.date.slice(0, 7) === invMonth).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
          // Fakturační rodiny: „fakturovat pod" (billing_map) má přednost, pak bill_group z kartotéky.
          const groupOf = new Map<string, string>();
          for (const c of clients) { if (c.bill_group && c.bill_group.trim()) groupOf.set(c.name, c.bill_group.trim()); }
          const billMapOf = new Map<string, string>(billingMap.map((b) => [b.name, b.bill_to]));
          const resolveGroup = (name: string) => billMapOf.get(name) || groupOf.get(name) || name;
          const byClient = new Map<string, Line[]>();
          for (const ln of monthLines) {
            const key = resolveGroup(ln.client);
            if (!byClient.has(key)) byClient.set(key, []);
            byClient.get(key)!.push(ln);
          }
          const invGroups = [...byClient.entries()].sort((a, b) => a[0].localeCompare(b[0], "cs"));
          // Rozdělení pro záložky: Individuály = ne-skupinové (+ extra), Skupinovky = skupinové (blok).
          const indGroups = invGroups.map(([c, lines]) => [c, lines.filter((l) => l.kind !== "blok")] as [string, Line[]]).filter(([, lines]) => lines.length > 0);
          const grpGroups = invGroups.map(([c, lines]) => [c, lines.filter((l) => l.kind === "blok")] as [string, Line[]]).filter(([, lines]) => lines.length > 0);
          // Sdílené vykreslení seznamu klientů s řádky (pro Individuály i Skupinovky).
          const renderBillingGroups = (groupsArr: [string, Line[]][], emptyMsg: string) =>
            groupsArr.length === 0 ? (
              <p className="text-sm text-gray-400 mb-6">{emptyMsg}</p>
            ) : (
              <div className="space-y-4 mb-6">
                {groupsArr.map(([client, lines], ci) => {
                  const sub = lines.reduce((s, x) => s + x.amount, 0);
                  const subPaid = lines.filter((l) => paidRefs.has(l.ref)).reduce((s, x) => s + x.amount, 0);
                  const allPaid = sub > 0 && subPaid >= sub;
                  return (
                    <div key={client} className="rounded-xl border border-gray-100 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 bg-gray-50 px-4 py-2">
                        <span className="font-semibold text-brand-dark">{client}</span>
                        <div className="flex items-center gap-3">
                          {allPaid ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">ZAPLACENO</span>
                          ) : subPaid > 0 ? (
                            <span className="text-[11px] text-gray-400">zapl. {subPaid.toLocaleString("cs-CZ")} / {sub.toLocaleString("cs-CZ")}</span>
                          ) : null}
                          <span className="text-sm font-bold text-green-700">{sub.toLocaleString("cs-CZ")} Kč</span>
                          <button type="button" onClick={() => openInvoice(client, lines.map((l) => ({ date: l.date, what: l.client !== client ? `${l.what} (${l.client})` : l.what, amount: l.amount })), ci + 1)} className="inline-flex items-center gap-1 rounded-md bg-brand-dark px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90">
                            <Receipt className="h-3.5 w-3.5" /> Fakturu
                          </button>
                        </div>
                      </div>
                      <div className="divide-y divide-gray-50">
                        {lines.map((ln, i) => {
                          const isPaid = paidRefs.has(ln.ref);
                          return (
                          <div key={i} onClick={() => togglePaid(ln.ref, !isPaid)} title="Klikni = zaplaceno / nezaplaceno" className={`flex cursor-pointer items-center gap-2 px-4 py-2 text-sm hover:bg-gray-50 ${isPaid ? "opacity-60" : ""}`}>
                            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${isPaid ? "border-emerald-500 bg-emerald-500 text-white" : "border-gray-300"}`}>{isPaid ? "✓" : ""}</span>
                            <span className={`h-2 w-2 shrink-0 rounded-full ${ln.kind === "staly" ? "bg-teal-500" : ln.kind === "lekce" ? "bg-violet-500" : ln.kind === "blok" ? "bg-orange-500" : ln.kind === "extra" ? "bg-cyan-500" : "bg-brand-blue"}`} title={ln.kind === "staly" ? "stálý klient" : ln.kind === "lekce" ? "jednorázová lekce" : ln.kind === "blok" ? "skupinová lekce" : ln.kind === "extra" ? "mimořádná položka" : "rezervace z webu"} />
                            <span className="capitalize text-gray-600 w-40 shrink-0">{ln.kind === "extra" ? "—" : fmtDateCs(ln.date)}</span>
                            <span className="text-gray-400 w-12 shrink-0">{ln.time}</span>
                            <span className={`truncate flex-1 ${isPaid ? "text-gray-400 line-through" : "text-gray-600"}`}>{ln.what}{ln.client !== client ? <span className="font-semibold text-brand-dark"> · {ln.client}</span> : ""}{ln.kind === "extra" ? " · extra" : ""}</span>
                            <span className="font-semibold text-brand-dark shrink-0">{ln.amount.toLocaleString("cs-CZ")} Kč</span>
                            {ln.kind === "extra" && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); delExtra(ln.ref.replace(/^extra:/, "")); }} title="Smazat položku" className="shrink-0 text-gray-300 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                            )}
                          </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          const lessonsTotal = monthLines.reduce((s, x) => s + x.amount, 0);
          // Příjem rozdělený pro jednotlivé záložky (Individuály vs. Skupinovky).
          const indTotal = monthLines.filter((l) => l.kind !== "blok").reduce((s, x) => s + x.amount, 0);
          const grpTotal = monthLines.filter((l) => l.kind === "blok").reduce((s, x) => s + x.amount, 0);
          // Agregace položek faktury po službách a OSOBÁCH: „služba (Anička) — Nx á cena".
          //  U rodin se u položky ukáže, čí lekce to je (osoba ≠ plátce).
          const aggregateInvoiceLines = (lines: Line[], payer: string): { date: string; what: string; amount: number }[] => {
            // Data lekcí do jednoho čitelného řetězce: stejný měsíc → „3., 10., 17., 24. 12."; jinak „3. 12., 2. 1."
            const fmtDatesCompact = (ds: string[]): string => {
              const parts = ds.filter(Boolean).sort().map((s) => { const [, m, d] = s.split("-"); return { d: Number(d), m: Number(m) }; });
              if (parts.length === 0) return "";
              const sameMonth = parts.every((p) => p.m === parts[0].m);
              return sameMonth
                ? parts.map((p) => `${p.d}.`).join(", ") + ` ${parts[0].m}.`
                : parts.map((p) => `${p.d}. ${p.m}.`).join(", ");
            };
            const map = new Map<string, { person: string; label: string; count: number; unitAmt: number; total: number; dates: string[] }>();
            for (const l of lines) {
              const key = `${l.client}|${l.svcLabel}|${l.amount}`;
              const g = map.get(key) || { person: l.client, label: l.svcLabel, count: 0, unitAmt: l.amount, total: 0, dates: [] as string[] };
              g.count += 1; g.total += l.amount; if (l.date) g.dates.push(l.date);
              map.set(key, g);
            }
            return [...map.values()]
              .sort((a, b) => {
                const ap = a.person === payer ? 0 : 1, bp = b.person === payer ? 0 : 1;
                if (ap !== bp) return ap - bp;                       // lekce plátce první
                if (a.person !== b.person) return a.person.localeCompare(b.person, "cs");
                return a.label.localeCompare(b.label, "cs");
              })
              .map((g) => {
                const who = g.person && g.person !== payer ? ` (${g.person})` : "";
                if (g.count > 1) {
                  const ds = fmtDatesCompact(g.dates);
                  const what = `${g.label}${who} — ${g.count}× á ${g.unitAmt.toLocaleString("cs-CZ")} Kč${ds ? ` (${ds})` : ""}`;
                  return { date: "", what, amount: g.total };
                }
                // Jedna lekce → datum rovnou do sloupce „Datum".
                return { date: g.dates[0] || "", what: `${g.label}${who}`, amount: g.total };
              });
          };
          // Úvodní věta: seznam služeb, které klient v měsíci opravdu měl (podle ceníku intro_term).
          const introServices = (lines: Line[]): string => {
            const terms: string[] = [];
            const seen = new Set<string>();
            for (const l of lines) {
              const t = catMap.get(l.svc)?.intro_term;
              if (t && !seen.has(t)) { seen.add(t); terms.push(t); }
            }
            if (terms.length === 0) return "poskytnuté služby";
            if (terms.length === 1) return terms[0];
            return terms.slice(0, -1).join(", ") + " a " + terms[terms.length - 1];
          };
          // Všechna jména, která můžou přijít na fakturu (pro nastavení rodin):
          //  klienti, stálí, jednorázoví, děti/účastníci ze soupisek a docházky bloků,
          //  rezervace + jména už použitá ve fakturačních rodinách (i vytvoření rodiče).
          const allBillNames = Array.from(new Set([
            ...clients.map((c) => c.name),
            ...recurring.map((r) => r.client_name),
            ...lessons.map((l) => l.client_name),
            ...blockMembers.map((m) => m.name),
            ...blockAttendance.map((a) => a.name),
            ...bookings.map((b) => b.contact_name),
            ...billingMap.map((b) => b.name),
            ...billingMap.map((b) => b.bill_to),
            ...extras.map((e) => e.client),
          ].filter((n): n is string => !!n && n.trim().length > 0))).sort((a, b) => a.localeCompare(b, "cs"));

          // Příjmy odjinud (ručně – fitko apod.) pro vybraný měsíc
          const monthFin = finEntries.filter((e) => e.kind === "income" && String(e.at).slice(0, 7) === invMonth);
          const manualTotal = monthFin.reduce((s, e) => s + Number(e.amount_kc), 0);
          const monthGrand = lessonsTotal + manualTotal;

          const year = invMonth.slice(0, 4);
          const yearMonths = Array.from({ length: 12 }, (_, i) => {
            const mm = String(i + 1).padStart(2, "0");
            const key = `${year}-${mm}`;
            const les = lessonLines.filter((x) => x.date.slice(0, 7) === key).reduce((s, x) => s + x.amount, 0);
            const man = finEntries.filter((e) => e.kind === "income" && String(e.at).slice(0, 7) === key).reduce((s, e) => s + Number(e.amount_kc), 0);
            return { mm, total: les + man };
          });
          const yearTotal = yearMonths.reduce((s, x) => s + x.total, 0);
          const maxMonth = Math.max(1, ...yearMonths.map((m) => m.total));
          const MSHORT = ["Led", "Úno", "Bře", "Dub", "Kvě", "Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis", "Pro"];
          const monthLabel = new Date(invMonth + "-01T00:00:00").toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });

          // Barvy zdrojů příjmů – každá kategorie jinou barvou
          const CAT_COLOR: Record<string, string> = {
            "Individuály": "#1976ff",          // fitness individuály + fitness lekce = jedno, modrá
            "Sportovní masáž": "#e11d48",      // růžovo-červená
            "Kruhový trénink": "#6d28d9",      // fialová
            "Příprava tenistů": "#0d9488",     // teal – odlišné od MS GEM
            "Tenis s EMESKOU (MŠ)": "#be185d", // růžová
            "Kroužek": "#65a30d",              // zelená
            "MS GEM": "#c2410c",               // oranžová
            "Kurz": "#eab308",                 // zlatá
            "MEMBER": "#0ea5e9",               // světle modrá (jiná než fitness)
            "VIP": "#a855f7",
            "VIP+": "#ea580c",
            "Extra / mimořádné": "#0891b2",
            "Jiné": "#64748b",
          };
          // Fitness individuály i ruční „Fitness lekce" se v grafech vykazují jako JEDNO = „Individuály"
          const normCat = (c: string) => {
            if (c === "Fitness individuály" || c === "Fitness lekce" || c === "Fitness trénink" || c === "Lekce" || c === "Individuály") return "Individuály";
            if (c === "Pohybová příprava tenistů" || c === "Příprava tenistů") return "Příprava tenistů";
            return c;
          };
          const FALLBACK_COLORS = ["#0ea5e9", "#14b8a6", "#f43f5e", "#8b5cf6", "#22c55e", "#eab308", "#f97316", "#06b6d4", "#db2777"];
          let fbIdx = 0;
          const catColorCache: Record<string, string> = {};
          const catColor = (c: string) => {
            const k = normCat(c);
            if (CAT_COLOR[k]) return CAT_COLOR[k];
            if (!catColorCache[k]) catColorCache[k] = FALLBACK_COLORS[(fbIdx++) % FALLBACK_COLORS.length];
            return catColorCache[k];
          };

          // Rozpad příjmů po měsících a kategoriích (vybraný rok)
          const monthCats = Array.from({ length: 12 }, () => ({}) as Record<string, number>);
          const addMC = (mIdx: number, cat: string, amt: number) => { monthCats[mIdx][cat] = (monthCats[mIdx][cat] ?? 0) + amt; };
          // Pevní měsíční plátci (Jiří) = paušál za MS GEM + MŠ → ve financích patří do oranžového dílu „MS GEM".
          const fixedPayerNames = new Set(billProfiles.filter((p) => p.monthly_fixed).map((p) => p.name));
          lessonLines.forEach((l) => {
            if (l.date.slice(0, 4) !== year || l.amount <= 0) return;
            const cat = l.kind === "blok"
              ? (l.what.replace(/ \(celý měsíc.*/, "") || "Skupinové lekce")
              : l.kind === "extra"
                ? (fixedPayerNames.has(l.client) ? "MS GEM" : "Extra / mimořádné")
                : "Individuály";
            addMC(Number(l.date.slice(5, 7)) - 1, cat, l.amount);
          });
          finEntries.filter((e) => e.kind === "income" && String(e.at).slice(0, 4) === year).forEach((e) => addMC(Number(String(e.at).slice(5, 7)) - 1, normCat(e.category), Number(e.amount_kc)));
          const yearByCat: Record<string, number> = {};
          monthCats.forEach((mc) => { for (const [c, v] of Object.entries(mc)) yearByCat[c] = (yearByCat[c] ?? 0) + v; });
          const orderedCats = Object.keys(yearByCat).sort((a, b) => yearByCat[b] - yearByCat[a]);
          const pieSlices = orderedCats.map((c) => ({ label: c, value: yearByCat[c], color: catColor(c) }));

          // ── ARCHIV: celá historie lekcí po klientech (napříč všemi měsíci) ──
          const archByClient = new Map<string, Line[]>();
          for (const ln of lessonLines) {
            if (!archByClient.has(ln.client)) archByClient.set(ln.client, []);
            archByClient.get(ln.client)!.push(ln);
          }
          const archClients = [...archByClient.keys()].sort((a, b) => a.localeCompare(b, "cs"));
          const archLines = (archClient && archByClient.get(archClient)
            ? [...archByClient.get(archClient)!].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
            : []);
          const archByMonth = new Map<string, Line[]>();
          for (const ln of archLines) {
            const mk = ln.date.slice(0, 7);
            if (!archByMonth.has(mk)) archByMonth.set(mk, []);
            archByMonth.get(mk)!.push(ln);
          }
          const archTotal = archLines.reduce((s, x) => s + x.amount, 0);

          // ── CELKEM: samostatná záložka – skutečný zisk (příjem − výdaje), stejný výpočet jako Faktury ──
          if (tab === "celkem") {
            const inCP = (d: string) => {
              if (!d) return false;
              if (celkemPeriod === "vse") return true;
              if (celkemPeriod === "mesic") return d.slice(0, 7) === invMonth;
              if (celkemPeriod === "rok") return d.slice(0, 4) === year;
              const months = celkemPeriod === "3m" ? 3 : celkemPeriod === "6m" ? 6 : 12;
              const n = new Date();
              const cut = new Date(n.getFullYear(), n.getMonth() - (months - 1), 1); // od 1. dne měsíce
              return d >= cut.toLocaleDateString("sv-SE");
            };
            const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
            const lekceCats = new Map<string, number>();
            const webCats = new Map<string, number>();
            const expCats = new Map<string, number>();
            for (const l of lessonLines) {
              if (l.amount <= 0 || !inCP(l.date)) continue;
              if (l.kind === "blok") add(lekceCats, l.svcLabel || "Skupinovky", l.amount);
              else if (l.kind === "extra") add(lekceCats, fixedPayerNames.has(l.client) ? "MS GEM" : "Ostatní lekce", l.amount);
              else add(lekceCats, "Individuály", l.amount);
            }
            for (const e of finEntries) {
              const d = String(e.at).slice(0, 10);
              if (!inCP(d)) continue;
              const amt = Number(e.amount_kc);
              if (e.kind === "expense") { add(expCats, e.category || "Výdaj", amt); continue; }
              const c = e.category;
              if (c === "MS GEM") add(lekceCats, "MS GEM", amt);
              else if (c === "Fitness lekce" || c === "Fitness individuály") add(lekceCats, "Individuály", amt);
              else if (c === "MEMBER" || c === "VIP" || c === "VIP+") add(webCats, `Členství ${c}`, amt);
              else if (c === "Kurz") add(webCats, "Kurzy", amt);
              else add(webCats, c || "Ostatní", amt);
            }
            const sumMap = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);
            const lekceTotal = sumMap(lekceCats);
            const webTotal = sumMap(webCats);
            const income = lekceTotal + webTotal;
            const expTotal = sumMap(expCats);
            const profit = income - expTotal;
            const sortedCats = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
            const colorFor = (label: string): string => {
              if (label === "Individuály") return "#1976ff";
              if (label === "MS GEM") return "#c2410c";
              if (label.includes("MEMBER")) return "#2563eb";
              if (label.includes("VIP+")) return "#d97706";
              if (label.includes("VIP")) return "#7c3aed";
              return catColor(label);
            };
            const periodLabel = celkemPeriod === "mesic" ? monthLabel : celkemPeriod === "rok" ? `rok ${year}` : celkemPeriod === "vse" ? "celou dobu" : celkemPeriod === "3m" ? "poslední 3 měsíce" : celkemPeriod === "6m" ? "posledních 6 měsíců" : "posledních 12 měsíců";
            const maxCat = Math.max(1, ...lekceCats.values(), ...webCats.values());
            const catRow = ([label, val]: [string, number]) => (
              <div key={label} className="flex items-center gap-2.5 px-3 py-1.5 text-sm">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorFor(label) }} />
                <span className="w-28 shrink-0 truncate text-gray-600">{label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${Math.round(val / maxCat * 100)}%`, background: colorFor(label) }} /></div>
                <span className="w-24 shrink-0 text-right font-semibold text-brand-dark">{val.toLocaleString("cs-CZ")} Kč</span>
              </div>
            );
            return (
              <section className="card p-6">
                <h2 className="inline-flex items-center gap-2 text-lg font-semibold text-brand-dark mb-1"><Sigma className="h-5 w-5 text-green-600" /> Celkem — tvůj skutečný zisk</h2>
                <p className="text-sm text-gray-500 mb-4">Všechny příjmy tvého projektu rozdělené na <span className="font-semibold text-brand-blue">Lekce</span> a <span className="font-semibold text-emerald-600">Web</span>, minus výdaje. Vyber si období.</p>

                <div className="mb-4 flex flex-wrap items-center gap-1.5">
                  {([["mesic", "Měsíc"], ["3m", "3 měsíce"], ["6m", "6 měsíců"], ["12m", "12 měsíců"], ["rok", `Rok ${year}`], ["vse", "Vše"]] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setCelkemPeriod(k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${celkemPeriod === k ? "bg-brand-dark text-white" : "bg-gray-100 text-gray-500 hover:text-brand-dark"}`}>{l}</button>
                  ))}
                </div>
                {(celkemPeriod === "mesic" || celkemPeriod === "rok") && (
                  <div className="mb-5 flex items-center gap-1.5">
                    <MonthPicker value={invMonth} onChange={setInvMonth} />
                    <button type="button" onClick={() => { const n = new Date(); setInvMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`); }} className="rounded-md border border-gray-200 px-2 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50">Tento</button>
                  </div>
                )}

                <div className="mb-5 rounded-xl bg-brand-dark px-4 py-3 text-white">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">Příjem celkem · {periodLabel}</p>
                  <p className="text-2xl font-bold">{income.toLocaleString("cs-CZ")} Kč</p>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div className="rounded-xl border-2 border-blue-100 overflow-hidden">
                    <div className="flex items-center justify-between bg-blue-50 px-3 py-2">
                      <span className="text-sm font-bold text-brand-blue">🟦 Lekce</span>
                      <span className="text-sm font-bold text-brand-dark">{lekceTotal.toLocaleString("cs-CZ")} Kč</span>
                    </div>
                    {lekceCats.size === 0 ? <p className="px-3 py-3 text-xs text-gray-400">Za toto období žádné lekce.</p> : sortedCats(lekceCats).map(catRow)}
                  </div>
                  <div className="rounded-xl border-2 border-emerald-100 overflow-hidden">
                    <div className="flex items-center justify-between bg-emerald-50 px-3 py-2">
                      <span className="text-sm font-bold text-emerald-600">🟩 Web</span>
                      <span className="text-sm font-bold text-brand-dark">{webTotal.toLocaleString("cs-CZ")} Kč</span>
                    </div>
                    {webCats.size === 0 ? <p className="px-3 py-3 text-xs text-gray-400">Za toto období žádné příjmy z webu (členství, produkty).</p> : sortedCats(webCats).map(catRow)}
                  </div>
                </div>

                <div className="mt-5 max-w-md rounded-xl border border-gray-200 overflow-hidden">
                  <div className="flex items-center justify-between bg-gray-50 px-3 py-2">
                    <span className="text-sm font-semibold text-brand-dark">Příjem celkem</span>
                    <span className="text-sm font-bold text-brand-dark">{income.toLocaleString("cs-CZ")} Kč</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-sm font-semibold text-red-600">− Výdaje</span>
                    <span className="text-sm font-bold text-red-600">{expTotal.toLocaleString("cs-CZ")} Kč</span>
                  </div>
                  {sortedCats(expCats).map(([l, v]) => (
                    <div key={l} className="flex items-center justify-between px-3 py-1 text-xs text-red-500">
                      <span className="truncate">{l}</span><span>−{v.toLocaleString("cs-CZ")} Kč</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t-2 border-emerald-200 bg-emerald-50 px-3 py-2.5">
                    <span className="font-semibold text-emerald-800">= Zisk</span>
                    <span className={`text-lg font-bold ${profit >= 0 ? "text-emerald-700" : "text-red-500"}`}>{profit.toLocaleString("cs-CZ")} Kč</span>
                  </div>
                </div>
                <p className="mt-3 text-xs text-gray-400">Zisk = příjem − výdaje za zvolené období. Výdaje a ruční příjmy zapisuješ rovnou níže (projeví se i v <strong>Účetnictví</strong>).</p>
                <div className="mt-5">
                  {renderFinPanel((at) => inCP(String(at).slice(0, 10)), periodLabel, { title: "Výdaje a ruční příjmy", subtitle: "Zapiš sem výdaje (a případné příjmy mimo faktury) s datem — spadnou do měsíce/roku podle data a rovnou se odečtou od zisku. Totéž vidíš i v Účetnictví." })}
                </div>
              </section>
            );
          }

          return (
          <section className="card p-6">
            <h2 className="text-lg font-semibold text-brand-dark mb-1">Lekce / měsíční vyúčtování</h2>
            <p className="text-sm text-gray-500 mb-5">
              Kolik komu naúčtovat za lekce + příjmy odjinud (MS GEM, fitness lekce). Faktury se generují,
              číslují a rozesílají v záložce <strong>Rozeslat</strong>; tady vidíš podklad a celkový přehled příjmů.
            </p>

            {/* Subzáložky + tisk měsíce */}
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-gray-100 p-1">
                {([["prehled", "Přehled"], ["individualy", "Individuály"], ["skupinovky", "Skupinovky"], ["fakturace", "Rozeslat"], ["nedoplatky", "Nedoplatky"], ["cenik", "Ceník"], ["archiv", "Archiv"]] as const).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFinView(k)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${finView === k ? "bg-brand-blue text-white shadow" : "text-gray-500 hover:text-brand-dark"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {(finView === "prehled" || finView === "individualy" || finView === "skupinovky") && (
                <button type="button" onClick={() => { if (typeof window !== "undefined") window.print(); }} className="inline-flex items-center gap-1 rounded-lg border border-brand-dark px-3 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light">
                  🖨 Vytisknout měsíc
                </button>
              )}
            </div>

            {/* Tisková verze měsíčního vyúčtování (A4) – na obrazovce skrytá */}
            {mounted && createPortal(
              <div className="pd-print pd-print-doc">
                <div className="pd-doc-head">POHYB DOMA — vyúčtování · <span style={{ textTransform: "capitalize" }}>{monthLabel}</span></div>
                {invGroups.length === 0 ? (
                  <p>V tomto měsíci nejsou žádné lekce.</p>
                ) : (
                  <div className="pd-doc-cols">
                    {invGroups.map(([client, lines]) => {
                      const sub = lines.reduce((s, x) => s + x.amount, 0);
                      // Seskup po službě + osobě + ceně, data vypiš za sebou (kompaktně).
                      const m = new Map<string, { label: string; person: string; dates: string[]; total: number }>();
                      for (const ln of [...lines].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
                        const key = `${ln.svcLabel}|${ln.client}|${ln.amount}`;
                        const g = m.get(key) || { label: ln.svcLabel, person: ln.client, dates: [], total: 0 };
                        if (ln.kind !== "extra" && ln.date) g.dates.push(new Date(ln.date + "T00:00:00").toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" }));
                        g.total += ln.amount;
                        m.set(key, g);
                      }
                      return (
                        <div key={client} className="pd-doc-cgroup">
                          <div className="pd-doc-chead"><span>{client}</span><span>{sub.toLocaleString("cs-CZ")} Kč</span></div>
                          {[...m.values()].map((g, i) => (
                            <div key={i} className="pd-doc-cline">
                              <span className="pd-doc-cwhat">{g.label}{g.person !== client ? ` (${g.person})` : ""}{g.dates.length ? `: ${g.dates.join(", ")}` : ""}{g.dates.length > 1 ? ` — ${g.dates.length}×` : ""}</span>
                              <span className="pd-doc-camt">{g.total.toLocaleString("cs-CZ")} Kč</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                    {monthFin.length > 0 && (
                      <div className="pd-doc-cgroup">
                        <div className="pd-doc-chead"><span>Příjmy odjinud</span><span>{manualTotal.toLocaleString("cs-CZ")} Kč</span></div>
                        {monthFin.map((e) => (
                          <div key={e.id} className="pd-doc-cline">
                            <span className="pd-doc-cwhat">{e.category}{e.note ? ` · ${e.note}` : ""}</span>
                            <span className="pd-doc-camt">{Math.round(Number(e.amount_kc)).toLocaleString("cs-CZ")} Kč</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="pd-doc-total"><span>Celkem za {monthLabel}</span><span>{monthGrand.toLocaleString("cs-CZ")} Kč</span></div>
              </div>,
              document.body
            )}

            {/* Výběr měsíce + celkový příjem (Měsíc + Individuály) */}
            {finView !== "archiv" && (
            <div className="flex flex-wrap items-end gap-3 mb-6">
              <div>
                <label className="block text-xs font-semibold text-brand-dark mb-1">Měsíc</label>
                <div className="flex items-center gap-1.5">
                  <MonthPicker value={invMonth} onChange={setInvMonth} />
                  <button
                    type="button"
                    onClick={() => { const n = new Date(); setInvMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`); }}
                    className="rounded-md border border-gray-200 px-2 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    Tento
                  </button>
                  <button
                    type="button"
                    onClick={() => { const n = new Date(); const p = new Date(n.getFullYear(), n.getMonth() - 1, 1); setInvMonth(`${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, "0")}`); }}
                    className="rounded-md border border-gray-200 px-2 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    Minulý
                  </button>
                </div>
              </div>
              {(() => {
                const box = finView === "individualy"
                  ? { lab: "Příjem z individuálů", val: indTotal }
                  : finView === "skupinovky"
                    ? { lab: "Příjem ze skupinovek", val: grpTotal }
                    : { lab: "Příjem celkem", val: monthGrand };
                return (
                  <div className="rounded-lg bg-green-50 px-4 py-2">
                    <p className="text-[11px] text-green-700 font-semibold uppercase tracking-wide">{box.lab} · <span className="capitalize">{monthLabel}</span></p>
                    <p className="text-xl font-bold text-green-800">{box.val.toLocaleString("cs-CZ")} Kč</p>
                    {box.lab === "Příjem celkem" && manualTotal > 0 && lessonsTotal > 0 && (
                      <p className="text-[11px] text-green-600">lekce {lessonsTotal.toLocaleString("cs-CZ")} + MS GEM {manualTotal.toLocaleString("cs-CZ")}</p>
                    )}
                  </div>
                );
              })()}
            </div>
            )}

            {/* INDIVIDUÁLY – vyúčtování lekcí po klientech */}
            {finView === "individualy" && (<>
            <h3 className="text-sm font-semibold text-brand-dark mb-2">Individuální lekce – komu naúčtovat</h3>
            {renderBillingGroups(indGroups, "V tomto měsíci nejsou žádné individuální lekce.")}

            {/* Přidat mimořádnou položku k člověku (i novému) */}
            <div className="mb-6 rounded-xl border border-gray-100 p-4">
              <p className="text-sm font-semibold text-brand-dark mb-1">+ Přidat mimořádnou položku</p>
              <p className="text-xs text-gray-500 mb-3">Hodina/služba mimo kalendář, nebo člověk jen tento měsíc. Přičte se k jeho vyúčtování za <strong>{monthLabel}</strong>. Napiš i úplně nové jméno.</p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[150px]">
                  <label className="block text-[11px] text-gray-500 mb-0.5">Komu</label>
                  <input list="bill-names" value={exClient} onChange={(e) => setExClient(e.target.value)} placeholder="jméno (i nové)" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                </div>
                <div className="flex-1 min-w-[150px]">
                  <label className="block text-[11px] text-gray-500 mb-0.5">Název</label>
                  <input value={exLabel} onChange={(e) => setExLabel(e.target.value)} placeholder="např. masáž, extra hodina" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                </div>
                <div className="w-24">
                  <label className="block text-[11px] text-gray-500 mb-0.5">Částka Kč</label>
                  <input type="number" value={exAmount} onChange={(e) => setExAmount(e.target.value)} placeholder="Kč" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                </div>
                <button type="button" onClick={() => addExtra(invMonth)} disabled={!exClient.trim() || !exLabel.trim()} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">Přidat</button>
              </div>
            </div>

            {/* Fakturační rodiny – sloučit pod jednoho plátce */}
            {(() => {
              // Rodiny = seskupení billing_map podle plátce (bill_to → členové)
              const famMap = new Map<string, string[]>();
              for (const b of billingMap) {
                if (!famMap.has(b.bill_to)) famMap.set(b.bill_to, []);
                famMap.get(b.bill_to)!.push(b.name);
              }
              const families = [...famMap.entries()].sort((a, b) => a[0].localeCompare(b[0], "cs"));
              const payerOptions = Array.from(new Set(billingMap.map((b) => b.bill_to))).sort((a, b) => a.localeCompare(b, "cs"));
              const addToFamily = () => {
                const m = famMember.trim(), p = famPayer.trim();
                if (!m || !p || m === p) return;
                saveBillTo(m, p);
                setFamMember("");
              };
              return (
              <details className="mb-6 rounded-xl border border-gray-100" open>
                <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-dark">👪 Fakturační rodiny <span className="font-normal text-gray-400">· sloučit víc lidí na jednu fakturu</span></summary>
                <div className="border-t border-gray-100 p-4">
                  <p className="text-xs text-gray-500 mb-3">Spoj lidi pod jednoho <strong>plátce</strong> (např. rodiče) – jejich lekce se pak sečtou na <strong>jednu fakturu</strong>. Plátce může být i někdo, kdo u tebe necvičí (napiš nové jméno, třeba „Novákovi"). <span className="text-gray-400">Dítě z PPT se nabídne, jen když je v soupisce skupiny.</span></p>

                  {/* Spojení osoby pod plátce */}
                  <div className="flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-3 mb-4">
                    <div className="min-w-[160px] flex-1">
                      <label className="block text-[11px] text-gray-500 mb-0.5">Osoba (dítě / člen)</label>
                      <input list="bill-names" value={famMember} onChange={(e) => setFamMember(e.target.value)} placeholder="koho sloučit" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                    </div>
                    <div className="text-gray-400 pb-2">→</div>
                    <div className="min-w-[160px] flex-1">
                      <label className="block text-[11px] text-gray-500 mb-0.5">Fakturovat pod (plátce)</label>
                      <input list="fam-payers" value={famPayer} onChange={(e) => setFamPayer(e.target.value)} placeholder="jméno plátce (i nové)" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                    </div>
                    <button type="button" onClick={addToFamily} disabled={!famMember.trim() || !famPayer.trim()} className="rounded-md bg-brand-dark px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">Spojit</button>
                  </div>

                  {/* Karty rodin */}
                  {families.length === 0 ? (
                    <p className="text-xs text-gray-400">Zatím žádná rodina. Výše spoj první dvě jména pod stejného plátce.</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {families.map(([payer, members]) => (
                        <div key={payer} className="rounded-lg border border-gray-100 p-3">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="font-semibold text-brand-dark">👤 {payer}</span>
                            <span className="ml-auto rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">{members.length} {members.length === 1 ? "osoba" : members.length < 5 ? "osoby" : "osob"}</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {members.sort((a, b) => a.localeCompare(b, "cs")).map((m) => (
                              <span key={m} className="inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-xs text-brand-dark">
                                {m}
                                <button type="button" onClick={() => saveBillTo(m, "")} className="text-gray-400 hover:text-red-500" title="Odebrat z rodiny">✕</button>
                              </span>
                            ))}
                            <button type="button" onClick={() => { setFamPayer(payer); setFamMember(""); }} className="rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500 hover:border-brand-blue hover:text-brand-blue" title="Přidat dalšího do této rodiny">+ přidat</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <datalist id="bill-names">{allBillNames.map((n) => <option key={n} value={n} />)}</datalist>
                  <datalist id="fam-payers">{payerOptions.map((n) => <option key={n} value={n} />)}</datalist>
                </div>
              </details>
              );
            })()}
            </>)}

            {/* SKUPINOVKY – vyúčtování skupinových lekcí po klientech */}
            {finView === "skupinovky" && (<>
            <h3 className="text-sm font-semibold text-brand-dark mb-2">Skupinové lekce – komu naúčtovat</h3>
            <p className="text-xs text-gray-500 mb-3">Kruháč, PPT a workshopy – stejně jako Individuály, jen skupinovky. V Rozeslat se obojí sečte na jednu fakturu.</p>
            {renderBillingGroups(grpGroups, "V tomto měsíci nejsou žádné skupinové lekce.")}
            </>)}

            {/* MĚSÍC – příjmy odjinud + celkem + grafy */}
            {finView === "prehled" && (<>
            {/* Roční přehled – grafy */}
            <h3 className="text-sm font-semibold text-brand-dark mb-1">Přehled roku {year} <span className="text-gray-400 font-normal">· celkem {yearTotal.toLocaleString("cs-CZ")} Kč</span></h3>
            <p className="text-xs text-gray-400 mb-3">Příjem po měsících, barevně podle zdroje. Klikni na měsíc pro detail nahoře.</p>

            {/* Sloupcový graf po měsících (stacked podle zdroje) */}
            <div className="rounded-xl border border-gray-100 p-4 mb-5" onMouseLeave={() => setBarTip(null)}>
              <div className="flex items-end gap-1.5">
                {yearMonths.map((m, i) => {
                  const cats = orderedCats.filter((c) => (monthCats[i][c] ?? 0) > 0);
                  const isSel = invMonth === `${year}-${m.mm}`;
                  const mLabel = new Date(Number(year), i, 1).toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
                  const hPct = (m.total / maxMonth) * 100;
                  return (
                    <button
                      key={m.mm}
                      type="button"
                      onClick={() => setInvMonth(`${year}-${m.mm}`)}
                      className="group flex flex-1 flex-col items-center gap-1"
                    >
                      {/* Pevně vysoká dráha sloupce – procenta se počítají proti ní, takže výška přesně odpovídá částce (popisek nad sloupcem už sloupec nekrátí). */}
                      <div className="relative h-44 w-full">
                        {m.total > 0 && (
                          <span
                            className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold text-gray-400 group-hover:text-brand-dark"
                            style={{ bottom: `calc(${hPct}% + 3px)` }}
                          >
                            {`${Math.round(m.total / 1000)}k`}
                          </span>
                        )}
                        <div
                          className={`absolute inset-x-0 bottom-0 flex flex-col-reverse overflow-hidden rounded-sm ${isSel ? "ring-2 ring-brand-dark ring-offset-1" : ""}`}
                          style={{ height: `${hPct}%`, minHeight: m.total > 0 ? "4px" : "0" }}
                        >
                          {cats.map((c) => (
                            <div
                              key={c}
                              onMouseEnter={(e) => setBarTip({ x: e.clientX, y: e.clientY, label: c, month: mLabel, amount: monthCats[i][c] })}
                              onMouseMove={(e) => setBarTip({ x: e.clientX, y: e.clientY, label: c, month: mLabel, amount: monthCats[i][c] })}
                              style={{ height: `${(monthCats[i][c] / m.total) * 100}%`, background: catColor(c) }}
                            />
                          ))}
                        </div>
                      </div>
                      <span className={`text-[10px] ${isSel ? "font-bold text-brand-dark" : "text-gray-500"}`}>{MSHORT[i]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Okamžitý tooltip nad dílem sloupce */}
            {barTip && (
              <div
                className="pointer-events-none fixed z-50 rounded-lg bg-white px-3 py-2 shadow-xl ring-1 ring-black/5"
                style={{ left: barTip.x, top: barTip.y - 14, transform: "translate(-50%, -100%)" }}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-dark">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: catColor(barTip.label) }} />
                  {barTip.label}
                </div>
                <div className="mt-0.5 text-[11px] capitalize text-gray-400">{barTip.month}</div>
                <div className="text-sm font-bold text-green-700">{Math.round(barTip.amount).toLocaleString("cs-CZ")} Kč</div>
              </div>
            )}

            {/* Koláč podle zdroje + legenda */}
            <div className="rounded-xl border border-gray-100 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">Příjmy podle zdroje · {year}</p>
              <Pie slices={pieSlices} />
            </div>
            </>)}

            {/* ROZESLAT – vygenerování a odeslání faktur za měsíc */}
            {finView === "fakturace" && (() => {
              const skipSet = new Set(invoiceSkip.filter((s) => s.month === invMonth).map((s) => s.payer_name));
              const groups = invGroups
                .map(([payer, lines]) => ({
                  payer,
                  total: lines.reduce((s, x) => s + x.amount, 0),
                  lines: aggregateInvoiceLines(lines, payer),
                  intro: fillIntro(invCfg?.intro_note, invMonth, introServices(lines)),
                }))
                .filter((g) => g.total > 0);
              const invByPayer = new Map(invoices.filter((i) => i.month === invMonth && i.status !== "storno").map((i) => [i.payer_name, i]));
              const toGenerate = groups.filter((g) => !invByPayer.has(g.payer) && !skipSet.has(g.payer));
              const monthInvoices = invoices.filter((i) => i.month === invMonth).sort((a, b) => a.number - b.number);
              const issuedWithMail = monthInvoices.filter((i) => i.status === "issued" && i.email);
              // Pevní měsíční plátci (Jiří) – ukážou se vždy NAHOŘE, s ručně zadávanou částkou
              const fixedPayers = billProfiles.filter((p) => p.monthly_fixed);
              const fixedNames = new Set(fixedPayers.map((p) => p.name));
              const realByPayer = new Map(groups.map((g) => [g.payer, g]));
              const fixedCards = fixedPayers
                .sort((a, b) => a.name.localeCompare(b.name, "cs"))
                .map((p) => realByPayer.get(p.name) ?? { payer: p.name, total: 0, lines: [] as { date: string; what: string; amount: number }[], intro: fillIntro(invCfg?.intro_note, invMonth, "") });
              const displayGroups = [...fixedCards, ...groups.filter((g) => !fixedNames.has(g.payer))];
              // POJISTKA: účtovatelné hodiny v měsíci, které zatím nejsou na žádné faktuře.
              //  – „vyřazené" (skip) = NEBUDOU fakturovány → červeně, vždy varovat.
              //  – „nevygenerované" = zahrne je tlačítko Vygenerovat → oranžově, jen když už se tento měsíc začalo generovat (ať to nekřičí na čistém startu).
              const uncovered = groups.filter((g) => !invByPayer.has(g.payer) && !fixedNames.has(g.payer));
              const uncoveredSkipped = uncovered.filter((g) => skipSet.has(g.payer));
              const uncoveredPending = uncovered.filter((g) => !skipSet.has(g.payer));
              const showPending = monthInvoices.length > 0;
              const showUncovered = uncoveredSkipped.length > 0 || (showPending && uncoveredPending.length > 0);
              // POJISTKA 2: vystavená faktura NESEDÍ s kalendářem (zapomenutá/přidaná hodina → ztráta/přeplatek).
              //  Minulé (uzavřené) měsíce už nehlídáme – řeší se jen aktuální a budoucí.
              const monthClosed = invMonth < new Date().toLocaleDateString("sv-SE").slice(0, 7);
              const mismatches = monthClosed ? [] : groups
                .filter((g) => { const iv = invByPayer.get(g.payer); return !!iv && !fixedNames.has(g.payer) && Math.round(iv.amount) !== Math.round(g.total); })
                .map((g) => { const iv = invByPayer.get(g.payer)!; return { payer: g.payer, iv, g, diff: g.total - iv.amount }; });
              // Náhled dokumentu faktury (ještě nevygenerované) z dat skupiny
              const openGroupPreview = (payer: string, total: number, lines: { date: string; what: string; amount: number }[], intro: string) => {
                const prof = billProfiles.find((p) => p.name === payer);
                const dd = new Date(); dd.setDate(dd.getDate() + (invCfg?.due_days ?? 7));
                setPreviewDoc({
                  number: null,
                  billTo: prof?.bill_name || payer,
                  address: prof?.address ?? null, ico: prof?.ico ?? null, dic: prof?.dic ?? null,
                  month: invMonth,
                  issuedOn: new Date().toLocaleDateString("sv-SE"),
                  dueOn: dd.toLocaleDateString("sv-SE"),
                  amount: total, vs: null, intro, lines, paid: false, qr: null,
                });
              };
              // Náhled vygenerované faktury = jak bude vypadat při odeslání TEĎ (příjemce bere z karty,
              //  kdybys ho opravil). Číslo, VS, částka, položky a datum zůstávají z faktury.
              const openInvoicePreview = (iv: InvoiceRow) => {
                const prof = billProfiles.find((p) => p.name === iv.payer_name);
                setPreviewDoc({
                  number: iv.number,
                  billTo: (prof?.bill_name?.trim()) || iv.bill_name || iv.payer_name,
                  address: prof ? (prof.address?.trim() || null) : iv.address,
                  ico: prof ? (prof.ico?.trim() || null) : iv.ico,
                  dic: prof ? (prof.dic?.trim() || null) : iv.dic,
                  month: iv.month,
                  issuedOn: iv.issued_on, dueOn: iv.due_on,
                  amount: iv.amount, vs: iv.vs,
                  intro: iv.intro, lines: iv.lines,
                  paid: iv.status === "paid",
                  qr: qrUrl(buildSpayd({ iban: BUSINESS.iban, amountKc: iv.amount, vs: iv.vs, number: iv.number })),
                });
              };
              // Přepočítat vystavenou fakturu podle aktuálního kalendáře (zachová číslo, VS, datum). Pak poslat znovu.
              const reSnapshotInvoice = async (iv: InvoiceRow, g: { total: number; lines: { date: string; what: string; amount: number }[]; intro: string }) => {
                if (iv.status === "paid") { setError(`Faktura #${iv.number} je zaplacená — tu už nepřepočítávej, řeš opravným dokladem.`); return; }
                if (!confirm(`Přepočítat fakturu #${iv.number} podle kalendáře?\nNová částka: ${g.total.toLocaleString("cs-CZ")} Kč (teď ${iv.amount.toLocaleString("cs-CZ")} Kč).\nČíslo zůstává. Potom ji pošli znovu.`)) return;
                const { error } = await supabase.from("invoices").update({ amount: g.total, lines: g.lines, intro: g.intro }).eq("id", iv.id);
                if (error) { setError("Přepočet selhal: " + error.message); return; }
                setInvoices((prev) => prev.map((i) => (i.id === iv.id ? { ...i, amount: g.total, lines: g.lines, intro: g.intro } : i)));
                setError(`✅ Faktura #${iv.number} přepočítána na ${g.total.toLocaleString("cs-CZ")} Kč. Teď ji pošli znovu („Poslat znovu").`);
              };
              // Náhled SKUTEČNÉ (už vygenerované) faktury – reálné datum, číslo i QR (ne dnešní dopočet).
              const STAT: Record<string, { label: string; cls: string }> = {
                issued: { label: "vystaveno", cls: "bg-amber-100 text-amber-700" },
                sent: { label: "odesláno", cls: "bg-blue-100 text-blue-700" },
                paid: { label: "zaplaceno", cls: "bg-emerald-100 text-emerald-700" },
                storno: { label: "stornováno", cls: "bg-gray-200 text-gray-500 line-through" },
              };
              return (
              <div>
                {/* Náhled celého dokumentu faktury (modal) */}
                {stornoInv && mounted && createPortal(
                  <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4" onClick={() => !invBusy && setStornoInv(null)}>
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                      <h3 className="text-lg font-bold text-brand-dark">Stornovat fakturu #{stornoInv.number}?</h3>
                      <p className="mt-2 text-sm text-gray-600">
                        Faktura <strong>#{stornoInv.number}</strong> ({stornoInv.payer_name}, {stornoInv.amount.toLocaleString("cs-CZ")} Kč) se označí jako <strong>stornovaná</strong> a {stornoInv.email ? <>klientovi se pošle <strong>oznámení na {stornoInv.email}</strong></> : "klient nemá e-mail, oznámení se nepošle"}. Číslo zůstane jako zrušené (nepoužije se znovu). Akce nejde vrátit.
                      </p>
                      <p className="mt-4 text-sm text-gray-600">Pro potvrzení přepiš tento kód:</p>
                      <div className="mt-1 mb-2 select-none rounded-lg bg-gray-100 px-3 py-2 text-center text-xl font-bold tracking-[0.3em] text-brand-dark">{invStornoCode}</div>
                      <input
                        autoFocus
                        value={invStornoTyped}
                        onChange={(e) => setInvStornoTyped(e.target.value.toUpperCase())}
                        placeholder="Přepiš kód"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-center text-lg font-semibold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-red-400"
                      />
                      <div className="mt-5 flex gap-3">
                        <button type="button" disabled={invBusy} onClick={() => setStornoInv(null)} className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40">Zpět</button>
                        <button type="button" disabled={invBusy || invStornoTyped.trim().toUpperCase() !== invStornoCode} onClick={() => confirmInvStorno()} className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">{invBusy ? "Stornuji…" : "Stornovat"}</button>
                      </div>
                    </div>
                  </div>,
                  document.body
                )}
                {previewDoc && mounted && createPortal(
                  <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={() => setPreviewDoc(null)}>
                    <div className="my-8 w-full max-w-[820px]" onClick={(e) => e.stopPropagation()}>
                      <div className="mb-2 flex justify-end">
                        <button type="button" onClick={() => setPreviewDoc(null)} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-brand-dark shadow hover:bg-gray-50">Zavřít ✕</button>
                      </div>
                      <InvoiceDocument business={BUSINESS} data={previewDoc} />
                    </div>
                  </div>,
                  document.body
                )}
                {/* PŘEHLED – vyfakturováno / zaplaceno / zbývá (živě podle „zaplaceno") */}
                {monthInvoices.length > 0 && (() => {
                  // Stornované faktury se do souhrnu nepočítají (nejsou vyfakturované ani dlužné).
                  const live = monthInvoices.filter((i) => i.status !== "storno");
                  const invTotal = live.reduce((s, i) => s + i.amount, 0);
                  const paidList = live.filter((i) => i.status === "paid");
                  const invPaid = paidList.reduce((s, i) => s + i.amount, 0);
                  const invRemaining = invTotal - invPaid;
                  const pct = invTotal > 0 ? Math.round((invPaid / invTotal) * 100) : 0;
                  const czk = (n: number) => n.toLocaleString("cs-CZ") + " Kč";
                  return (
                    <div className="mb-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Vyfakturováno</div>
                          <div className="mt-1 text-lg font-bold text-brand-dark sm:text-xl">{czk(invTotal)}</div>
                          <div className="text-[11px] text-gray-400">{live.length}× faktura</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Zaplaceno</div>
                          <div className="mt-1 text-lg font-bold text-emerald-600 sm:text-xl">{czk(invPaid)}</div>
                          <div className="text-[11px] text-gray-400">{paidList.length}× zaplaceno</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Zbývá</div>
                          <div className="mt-1 text-lg font-bold text-amber-600 sm:text-xl">{czk(invRemaining)}</div>
                          <div className="text-[11px] text-gray-400">{live.length - paidList.length}× čeká</div>
                        </div>
                      </div>
                      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-1 text-center text-[11px] text-gray-400">{pct} % uhrazeno</div>
                    </div>
                  );
                })()}

                {/* POJISTKA – neúčtované hodiny za vybraný měsíc */}
                {showUncovered && (
                  <div className="mb-4 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 text-sm">
                    <p className="font-bold text-amber-900">⚠️ Neúčtované hodiny za {monthLabelCs(invMonth)}</p>
                    <p className="mt-0.5 mb-2 text-amber-800">Tyto hodiny zatím nejsou na žádné faktuře. Zkontroluj, že na nikoho nezapomínáš (třeba na nového klienta), než začneš rozesílat.</p>
                    <ul className="space-y-1.5">
                      {uncoveredSkipped.map((g) => (
                        <li key={g.payer} className="rounded-lg bg-white/80 px-3 py-2">
                          <span className="font-semibold text-red-700">{g.payer}</span>
                          <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">vyřazeno – NEBUDE fakturováno</span>
                          <div className="mt-0.5 text-gray-700">{g.lines.map((l) => l.what).join(" · ")} — <strong>{g.total.toLocaleString("cs-CZ")} Kč</strong></div>
                        </li>
                      ))}
                      {showPending && uncoveredPending.map((g) => (
                        <li key={g.payer} className="rounded-lg bg-white/80 px-3 py-2">
                          <span className="font-semibold text-amber-900">{g.payer}</span>
                          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">ještě nevygenerováno</span>
                          <div className="mt-0.5 text-gray-700">{g.lines.map((l) => l.what).join(" · ")} — <strong>{g.total.toLocaleString("cs-CZ")} Kč</strong></div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* POJISTKA 2 – vystavené faktury nesedí s kalendářem */}
                {mismatches.length > 0 && (
                  <div className="mb-4 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-sm">
                    <p className="font-bold text-red-800">⚠️ Faktury nesedí s kalendářem</p>
                    <p className="mt-0.5 mb-2 text-red-700">Vystavená faktura má jinou částku, než kolik vychází z kalendáře teď — mohl jsi zapomenout (nebo přidat) hodinu. Zkontroluj a případně přepočítej, ať nepřicházíš o peníze. Po přepočtu fakturu <strong>pošli znovu</strong>.</p>
                    <ul className="space-y-1.5">
                      {mismatches.map(({ payer, iv, g, diff }) => (
                        <li key={iv.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white/80 px-3 py-2">
                          <span className="font-semibold text-red-800">{payer}</span>
                          <span className="text-gray-600">faktura #{iv.number}: <strong>{iv.amount.toLocaleString("cs-CZ")} Kč</strong> · kalendář teď: <strong>{g.total.toLocaleString("cs-CZ")} Kč</strong></span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${diff > 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{diff > 0 ? `chybí ${diff.toLocaleString("cs-CZ")} Kč` : `přeplatek ${Math.abs(diff).toLocaleString("cs-CZ")} Kč`}</span>
                          {iv.status !== "paid" ? (
                            <button type="button" onClick={() => reSnapshotInvoice(iv, g)} className="ml-auto rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:opacity-90">Přepočítat na {g.total.toLocaleString("cs-CZ")} Kč</button>
                          ) : (
                            <span className="ml-auto text-xs text-gray-500">zaplaceno — řeš opravným dokladem</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Nápověda + úvodní věta – sbalené, ať neberou místo */}
                <details className="mb-4 rounded-xl border border-gray-100 bg-gray-50/60 px-4 py-2 text-sm">
                  <summary className="cursor-pointer select-none font-semibold text-gray-500">ℹ️ Jak to funguje &amp; úvodní věta na faktuře</summary>
                  <div className="mt-3 text-brand-dark">
                    <p className="font-semibold mb-1">Jak to funguje</p>
                    <ol className="list-decimal pl-5 space-y-0.5 text-gray-600">
                      <li>U každého plátce vyplň <strong>e-mail</strong> (a případně jméno/adresu/IČO/DIČ). Kdo tento měsíc nebyl, zaškrtni <strong>„nefakturovat"</strong> – vypadne z hromady.</li>
                      <li>Rozklikni <strong>Náhled</strong> u každého a zkontroluj větu i částky.</li>
                      <li><strong>Vygenerovat faktury</strong> – přidělí čísla (další: <strong>{invCfg?.next_number ?? "?"}</strong>), splatnost {invCfg?.due_days ?? 7} dní. Nic se ještě neposílá.</li>
                      <li>Projdi hotové faktury (odkaz Náhled ↗), pak <strong>Rozeslat vše</strong> – teprve teď jdou e-maily s QR.</li>
                    </ol>
                  </div>
                  <div className="mt-4">
                    <label className="block text-xs font-bold uppercase tracking-wide text-gray-400 mb-1">Úvodní věta na faktuře</label>
                    <textarea
                      defaultValue={invCfg?.intro_note ?? "Dobrý den, fakturuji Vám za {sluzby} poskytnuté v období {mesic}:"}
                      onBlur={(e) => { const v = e.target.value; if (v.trim() !== (invCfg?.intro_note ?? "").trim()) saveIntroNote(v); }}
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-400">
                      Většinou ji měnit nemusíš — je pořád stejná. <code>{"{sluzby}"}</code> se samo nahradí výčtem služeb, které klient měl (podle ceníku), <code>{"{mesic}"}</code> názvem měsíce.
                    </p>
                  </div>
                </details>

                {groups.length === 0 && monthInvoices.length === 0 && fixedPayers.length === 0 ? (
                  <p className="text-sm text-gray-400">V tomto měsíci není co fakturovat.</p>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={invBusy || toGenerate.length === 0}
                        onClick={() => generateInvoices(invMonth, toGenerate)}
                        className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
                      >
                        {invBusy ? "Pracuji…" : `Vygenerovat faktury (${toGenerate.length})`}
                      </button>
                      <button
                        type="button"
                        disabled={invBusy || issuedWithMail.length === 0}
                        onClick={() => { if (confirm(`Opravdu rozeslat ${issuedWithMail.length} faktur e-mailem klientům?`)) sendAllInvoices(invMonth); }}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
                      >
                        ✉ Rozeslat vše ({issuedWithMail.length})
                      </button>
                      <button
                        type="button"
                        disabled={invBusy}
                        onClick={() => sendTestInvoiceEmail()}
                        title={`Pošle ukázkový e-mail s PDF na ${BUSINESS.email}. Negeneruje fakturu ani neposouvá čísla.`}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                      >
                        🧪 Poslat zkušební e-mail sobě
                      </button>
                    </div>

                    <div className="space-y-3">
                      {displayGroups.map((g) => {
                        const prof = billProfiles.find((p) => p.name === g.payer);
                        const inv = invByPayer.get(g.payer);
                        const st = inv ? (STAT[inv.status] ?? STAT.issued) : null;
                        const skipped = skipSet.has(g.payer);
                        const isFixed = fixedNames.has(g.payer);
                        const fixedLbl = prof?.fixed_label || "Fakturace";
                        const fixedEx = extras.find((e) => e.month === invMonth && e.client === g.payer);
                        return (
                          <div key={g.payer} className={`rounded-xl border p-4 ${isFixed ? "border-blue-200 bg-blue-50/40" : skipped ? "border-gray-100 bg-gray-50 opacity-60" : "border-gray-100"}`}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-brand-dark">{g.payer}</span>
                              {!isFixed && (
                                inv ? (
                                  (monthClosed || Math.round(inv.amount) === Math.round(g.total))
                                    ? <span title={monthClosed ? "Uzavřený měsíc" : "Částka na faktuře sedí s kalendářem"} aria-label="sedí s kalendářem" className="text-base font-bold leading-none text-emerald-600">✓</span>
                                    : <span title={`Faktura ${inv.amount.toLocaleString("cs-CZ")} Kč vs. kalendář ${g.total.toLocaleString("cs-CZ")} Kč`} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">⚠ nesedí: {inv.amount.toLocaleString("cs-CZ")} vs {g.total.toLocaleString("cs-CZ")} Kč</span>
                                ) : (
                                  <span title="Odpovídá kalendáři (faktura se teprve vystaví)" aria-label="sedí s kalendářem" className="text-base font-bold leading-none text-emerald-600">✓</span>
                                )
                              )}
                              {isFixed && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-600">pevná faktura</span>}
                              {skipped && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-500">tento měsíc nefakturováno</span>}
                              {isFixed && !inv ? (
                                <span className="ml-auto flex items-center gap-1">
                                  <input
                                    type="number" placeholder="částka Kč"
                                    defaultValue={fixedEx?.amount_kc ?? ""}
                                    onBlur={(e) => { const v = e.target.value; if ((v.trim() === "" ? 0 : Number(v)) !== (fixedEx?.amount_kc ?? 0)) setFixedAmount(g.payer, fixedLbl, v); }}
                                    className="w-28 rounded-md border border-blue-200 px-2 py-1 text-right text-sm font-semibold"
                                  />
                                  <span className="text-xs text-gray-400">Kč</span>
                                </span>
                              ) : (
                                <span className="ml-auto font-semibold text-brand-dark" title={inv ? "Částka z vystavené faktury (zamrzlá)" : "Živý součet z kalendáře (faktura ještě není)"}>{(inv ? inv.amount : g.total).toLocaleString("cs-CZ")} Kč</span>
                              )}
                              {inv && st && (
                                <a href={`/faktura/${inv.token}`} target="_blank" rel="noreferrer" title="Zobrazit skutečně odeslanou fakturu (uložený stav)" className={`rounded-full px-2 py-0.5 text-xs font-semibold hover:opacity-80 ${st.cls}`}>#{inv.number} · {st.label} ↗</a>
                              )}
                            </div>
                            {isFixed && <p className="mt-1 text-xs text-gray-400">{fixedLbl} — napiš částku za <span className="capitalize">{monthLabel}</span> (kolik ti Jiří pošle). Prázdné = tento měsíc nefakturovat.</p>}

                            {/* Náhled = jak faktura vypadá při odeslání teď (s opravenými údaji z karty) */}
                            {(inv || g.total > 0) && (
                              <button type="button" onClick={() => (inv ? openInvoicePreview(inv) : openGroupPreview(g.payer, g.total, g.lines, g.intro))} className="mt-2 text-xs font-semibold text-blue-600 hover:underline">👁 Náhled faktury</button>
                            )}

                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              <input
                                type="email" placeholder="E-mail plátce *"
                                defaultValue={prof?.email ?? ""}
                                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (prof?.email ?? "")) saveBillProfile(g.payer, { email: v }); }}
                                className={`px-3 py-2 rounded-lg border text-sm ${prof?.email ? "border-gray-200" : "border-amber-300 bg-amber-50"}`}
                              />
                              <input
                                type="text" placeholder="Jméno / název na faktuře (když jiné)"
                                defaultValue={prof?.bill_name ?? ""}
                                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (prof?.bill_name ?? "")) saveBillProfile(g.payer, { bill_name: v }); }}
                                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                              />
                              <input
                                type="text" placeholder="Adresa (nepovinné)"
                                defaultValue={prof?.address ?? ""}
                                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (prof?.address ?? "")) saveBillProfile(g.payer, { address: v }); }}
                                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                              />
                              <input
                                type="text" placeholder="IČO (nepovinné)"
                                defaultValue={prof?.ico ?? ""}
                                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (prof?.ico ?? "")) saveBillProfile(g.payer, { ico: v }); }}
                                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                              />
                              <input
                                type="text" placeholder="DIČ (nepovinné)"
                                defaultValue={prof?.dic ?? ""}
                                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (prof?.dic ?? "")) saveBillProfile(g.payer, { dic: v }); }}
                                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                              />
                            </div>

                            {!inv && (
                              <div className="mt-3 flex flex-wrap items-center gap-3">
                                {!isFixed && g.total > 0 && !skipped && (
                                  <button
                                    type="button"
                                    disabled={invBusy}
                                    onClick={() => { if (confirm(`Vygenerovat fakturu jen pro ${g.payer} (${g.total.toLocaleString("cs-CZ")} Kč)?\nDostane další číslo v řadě. Nic se zatím neposílá.`)) generateInvoices(invMonth, [g]); }}
                                    title="Vystaví fakturu jen tomuto plátci – ostatních se to nedotkne."
                                    className="rounded-md bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
                                  >
                                    {invBusy ? "Pracuji…" : "Vygenerovat jen tuto"}
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                                  <input type="checkbox" checked={skipped} onChange={(e) => toggleSkip(invMonth, g.payer, e.target.checked)} />
                                  tento měsíc nefakturovat (nebyl / vyřadit z hromadného odeslání)
                                </label>
                              </div>
                            )}
                            {inv && (inv.status === "storno" ? (
                              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-semibold text-gray-500">stornováno{inv.storno_at ? ` · ${fmtCzDate(inv.storno_at.slice(0, 10))}` : ""}</span>
                                <span className="text-xs text-gray-400">Číslo #{inv.number} zrušeno. Opravenou vystavíš výše (dostane nové číslo).</span>
                                <a href={`/api/faktura-pdf/${inv.token}`} download={`faktura-${inv.number}.pdf`} className="ml-auto font-semibold text-gray-500 hover:text-brand-dark hover:underline" title="Stáhnout PDF (pošli e-mailem, přes WhatsApp…)">⬇ PDF</a>
                              </div>
                            ) : (<>
                              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                                {inv.email ? (
                                  inv.status === "issued" ? (
                                    <button type="button" disabled={invBusy} onClick={() => sendInvoice(inv)} className="text-blue-700 font-semibold hover:underline disabled:opacity-40">Odeslat jen tuto</button>
                                  ) : (
                                    <button type="button" disabled={invBusy} onClick={() => resendInvoice(inv)} className="text-blue-700 font-semibold hover:underline disabled:opacity-40">Poslat znovu</button>
                                  )
                                ) : (
                                  <span className="font-semibold text-red-500">chybí e-mail</span>
                                )}
                                {deliveryBadges(inv)}
                                <a href={`/api/faktura-pdf/${inv.token}`} download={`faktura-${inv.number}.pdf`} className="font-semibold text-gray-500 hover:text-brand-dark hover:underline" title="Stáhnout PDF (pošli e-mailem, přes WhatsApp…)">⬇ PDF</a>
                                {inv.status === "issued" && (
                                  <button type="button" onClick={() => { setEditIntroId(editIntroId === inv.id ? null : inv.id); setEditIntroText(inv.intro ?? ""); }} className="font-semibold text-gray-500 hover:text-brand-dark hover:underline" title="Upravit úvodní text této faktury">{editIntroId === inv.id ? "Zavřít text" : "✏ Upravit text"}</button>
                                )}
                                {inv.status === "sent" && inv.email && (
                                  <button type="button" disabled={invBusy} onClick={() => sendReminder(inv)} className="font-semibold text-amber-700 hover:underline disabled:opacity-40" title="Jemné připomenutí platby na e-mail klienta">⏳ Poslat upomínku</button>
                                )}
                                <label className="inline-flex items-center gap-1.5 text-gray-600">
                                  <input type="checkbox" checked={inv.status === "paid"} onChange={(e) => setInvoicePaid(inv, e.target.checked)} />
                                  zaplaceno
                                </label>
                                {inv.status === "issued" && (
                                  <button type="button" onClick={() => { if (confirm(`Smazat fakturu #${inv.number}? Číslo se už nevrátí do pořadí.`)) deleteInvoice(inv.id); }} className="ml-auto text-gray-300 hover:text-red-500" title="Smazat rozpracovanou fakturu"><Trash2 className="h-4 w-4" /></button>
                                )}
                                {inv.status === "sent" && (
                                  <button type="button" disabled={invBusy} onClick={() => openStorno(inv)} className="ml-auto font-semibold text-red-600 hover:underline" title="Zrušit odeslanou fakturu a poslat klientovi oznámení">Stornovat</button>
                                )}
                              </div>
                              {editIntroId === inv.id && (
                                <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                                  <label className="block text-xs font-semibold text-gray-500 mb-1">Úvodní text této faktury</label>
                                  <textarea value={editIntroText} onChange={(e) => setEditIntroText(e.target.value)} rows={3} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Např. Dobrý den, fakturuji Vám za…" />
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <button type="button" onClick={() => updateInvoiceIntro(inv.id, editIntroText.trim())} className="rounded-md bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">Uložit text</button>
                                    <button type="button" onClick={() => setEditIntroId(null)} className="text-xs font-semibold text-gray-400 hover:text-gray-600">Zrušit</button>
                                    <span className="text-[11px] text-gray-400">Projeví se v náhledu i PDF. Platí jen pro tuhle fakturu.</span>
                                  </div>
                                </div>
                              )}
                              </>
                            ))}
                          </div>
                        );
                      })}

                      {/* Faktury bez odpovídající skupiny (např. smazaná lekce) */}
                      {monthInvoices.filter((i) => !groups.some((g) => g.payer === i.payer_name)).map((inv) => {
                        const st = STAT[inv.status] ?? STAT.issued;
                        return (
                          <div key={inv.id} className="rounded-xl border border-gray-100 p-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-brand-dark">{inv.payer_name}</span>
                              <span className="ml-auto font-semibold text-brand-dark">{inv.amount.toLocaleString("cs-CZ")} Kč</span>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>#{inv.number} · {st.label}</span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                              <a href={`/faktura/${inv.token}`} target="_blank" rel="noreferrer" className="text-blue-600 underline">Náhled faktury ↗</a>
                              <a href={`/api/faktura-pdf/${inv.token}`} download={`faktura-${inv.number}.pdf`} className="font-semibold text-gray-500 hover:text-brand-dark hover:underline" title="Stáhnout PDF (pošli e-mailem, přes WhatsApp…)">⬇ PDF</a>
                              {inv.status === "storno" ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-semibold text-gray-500">stornováno{inv.storno_at ? ` · ${fmtCzDate(inv.storno_at.slice(0, 10))}` : ""}</span>
                              ) : (
                                <>
                                  {inv.email ? (
                                    inv.status === "issued" ? (
                                      <button type="button" disabled={invBusy} onClick={() => sendInvoice(inv)} className="text-blue-700 font-semibold hover:underline disabled:opacity-40">Odeslat jen tuto</button>
                                    ) : (
                                      <button type="button" disabled={invBusy} onClick={() => resendInvoice(inv)} className="text-blue-700 font-semibold hover:underline disabled:opacity-40">Poslat znovu</button>
                                    )
                                  ) : (
                                    <span className="font-semibold text-red-500">chybí e-mail</span>
                                  )}
                                  {deliveryBadges(inv)}
                                  {inv.status === "issued" && (
                                    <button type="button" onClick={() => { setEditIntroId(editIntroId === inv.id ? null : inv.id); setEditIntroText(inv.intro ?? ""); }} className="font-semibold text-gray-500 hover:text-brand-dark hover:underline" title="Upravit úvodní text této faktury">{editIntroId === inv.id ? "Zavřít text" : "✏ Upravit text"}</button>
                                  )}
                                  {inv.status === "sent" && inv.email && (
                                    <button type="button" disabled={invBusy} onClick={() => sendReminder(inv)} className="font-semibold text-amber-700 hover:underline disabled:opacity-40" title="Jemné připomenutí platby na e-mail klienta">⏳ Poslat upomínku</button>
                                  )}
                                  <label className="inline-flex items-center gap-1.5 text-gray-600">
                                    <input type="checkbox" checked={inv.status === "paid"} onChange={(e) => setInvoicePaid(inv, e.target.checked)} />
                                    zaplaceno
                                  </label>
                                  {inv.status === "issued" && (
                                    <button type="button" onClick={() => { if (confirm(`Smazat fakturu #${inv.number}?`)) deleteInvoice(inv.id); }} className="ml-auto text-gray-300 hover:text-red-500" title="Smazat rozpracovanou fakturu"><Trash2 className="h-4 w-4" /></button>
                                  )}
                                  {inv.status === "sent" && (
                                    <button type="button" disabled={invBusy} onClick={() => openStorno(inv)} className="ml-auto font-semibold text-red-600 hover:underline" title="Zrušit odeslanou fakturu a poslat klientovi oznámení">Stornovat</button>
                                  )}
                                </>
                              )}
                            </div>
                            {editIntroId === inv.id && (
                              <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                                <label className="block text-xs font-semibold text-gray-500 mb-1">Úvodní text této faktury</label>
                                <textarea value={editIntroText} onChange={(e) => setEditIntroText(e.target.value)} rows={3} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Např. Dobrý den, fakturuji Vám za…" />
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <button type="button" onClick={() => updateInvoiceIntro(inv.id, editIntroText.trim())} className="rounded-md bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">Uložit text</button>
                                  <button type="button" onClick={() => setEditIntroId(null)} className="text-xs font-semibold text-gray-400 hover:text-gray-600">Zrušit</button>
                                  <span className="text-[11px] text-gray-400">Projeví se v náhledu i PDF. Platí jen pro tuhle fakturu.</span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
              );
            })()}

            {/* CENÍK – služby, ceny a individuální slevy */}
            {finView === "prehled" && (() => {
              const czk = (n: number) => n.toLocaleString("cs-CZ") + " Kč";
              const WD = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
              const wdIdx = [1, 2, 3, 4, 5, 6, 0]; // mapování Po..Ne na getDay()
              const Bar = ({ val, max, color }: { val: number; max: number; color: string }) => (
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full" style={{ width: `${max > 0 ? Math.round((val / max) * 100) : 0}%`, background: color }} />
                </div>
              );
              const nowP = new Date();
              const todayKeyP = nowP.toLocaleDateString("sv-SE");
              // Období ohraničené KALENDÁŘNĚ (od 1. dne měsíce), nebo vlastní rozsah od–do.
              let pFrom = ""; let pTo = todayKeyP;
              if (analPeriod === "all") { pFrom = ""; pTo = "9999-12-31"; }
              else if (analPeriod === "months") { pFrom = ""; pTo = "9999-12-31"; }
              else if (analPeriod === "custom") { pFrom = analFrom; pTo = analTo || todayKeyP; }
              else if (analPeriod === "year") { pFrom = `${nowP.getFullYear()}-01-01`; pTo = `${nowP.getFullYear()}-12-31`; }
              else { const M = analPeriod === "12m" ? 12 : analPeriod === "6m" ? 6 : analPeriod === "1m" ? 1 : 3; pFrom = new Date(nowP.getFullYear(), nowP.getMonth() - (M - 1), 1).toLocaleDateString("sv-SE"); }
              const monthSet = new Set(analMonths);
              const inPeriod = (dateStr: string) => analPeriod === "months"
                ? (!!dateStr && monthSet.has(dateStr.slice(0, 7)))
                : (!!dateStr && (!pFrom || dateStr >= pFrom) && dateStr <= pTo);
              return (
                <div className="mt-8 border-t border-gray-100 pt-6">
                  <h3 className="mb-3 text-sm font-semibold text-brand-dark">Rozbor — kdo, kdy a kolik</h3>
                  {/* Pod-záložky produktů */}
                  <div className="mb-3 inline-flex rounded-lg bg-gray-100 p-1">
                    {([["ind", "Individuály"], ["grp", "Skupinovky"]] as const).map(([k, l]) => (
                      <button key={k} type="button" onClick={() => { setProdView(k); setProdSrc(null); }} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${prodView === k ? "bg-brand-blue text-white shadow" : "text-gray-500 hover:text-brand-dark"}`}>{l}</button>
                    ))}
                  </div>
                  {/* Přepínač období */}
                  <div className="mb-5 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-gray-400">Měsíce:</span>
                    <MonthMultiPicker
                      value={analPeriod === "months" ? analMonths : []}
                      onChange={(ms) => { setAnalMonths(ms); if (ms.length) { setAnalPeriod("months"); } else { setAnalPeriod("12m"); } }}
                    />
                    <span className="text-xs text-gray-300">nebo dny:</span>
                    <span className="inline-flex items-center gap-1">
                      <DatePicker value={analFrom} onChange={(v) => { setAnalFrom(v); setAnalMonths([]); setAnalPeriod("custom"); }} placeholder="od" />
                      <span className="text-xs text-gray-400">–</span>
                      <DatePicker value={analTo} onChange={(v) => { setAnalTo(v); setAnalMonths([]); setAnalPeriod("custom"); }} placeholder="do" />
                    </span>
                    {([["year", "Tento rok"], ["all", "Vše"]] as const).map(([k, l]) => (
                      <button key={k} type="button" onClick={() => { setAnalMonths([]); setAnalPeriod(k); }} className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${analPeriod === k ? "bg-brand-dark text-white" : "bg-gray-100 text-gray-500 hover:text-brand-dark"}`}>{l}</button>
                    ))}
                  </div>

                  {prodView === "grp" ? (() => {
                    const grpLines = lessonLines.filter((l) => l.kind === "blok" && l.amount > 0 && inPeriod(l.date));
                    if (grpLines.length === 0) return <p className="text-sm text-gray-400">Za zvolené období nejsou žádné skupinové lekce. Zkus delší období, nebo se tu kruháč/PPT/workshopy objeví, jakmile proběhnou a budou mít docházku.</p>;
                    const byProduct = new Map<string, typeof grpLines>();
                    for (const l of grpLines) { const k = l.svcLabel || "Skupinové"; if (!byProduct.has(k)) byProduct.set(k, []); byProduct.get(k)!.push(l); }
                    const products = [...byProduct.entries()].map(([label, lines]) => ({ label, lines, total: lines.reduce((s, x) => s + x.amount, 0) })).sort((a, b) => b.total - a.total);
                    const grandTotal = Math.max(1, products.reduce((s, p) => s + p.total, 0));
                    const shownProducts = prodSrc ? products.filter((p) => p.label === prodSrc) : products;
                    // Tržba po klientech napříč produkty (kdo chodí na kruháč i PPT i workshop).
                    const grpByClient = new Map<string, { total: number; byProd: Map<string, number> }>();
                    for (const l of grpLines) { const who = resolveGroup(l.client); const e = grpByClient.get(who) || { total: 0, byProd: new Map<string, number>() }; e.total += l.amount; e.byProd.set(l.svcLabel || "?", (e.byProd.get(l.svcLabel || "?") ?? 0) + l.amount); grpByClient.set(who, e); }
                    const clientRows = [...grpByClient.entries()].map(([name, e]) => ({ name, total: e.total, prods: [...e.byProd.entries()].sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.total - a.total);
                    const maxCR = Math.max(1, ...clientRows.map((x) => x.total));
                    return (
                      <div className="space-y-6">
                        <p className="text-xs text-gray-400">Skupinové produkty (kruháč, PPT, workshopy) — tržba a účast za období. Barvy odlišují produkty; klikni čip pro jeden.</p>
                        <div>
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            <button type="button" onClick={() => setProdSrc(null)} className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${!prodSrc ? "bg-brand-dark text-white" : "bg-gray-100 text-gray-500 hover:text-brand-dark"}`}>Vše</button>
                            {products.map((p) => (
                              <button key={p.label} type="button" onClick={() => setProdSrc(prodSrc === p.label ? null : p.label)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${prodSrc === p.label ? "text-white" : "bg-gray-100 text-gray-600 hover:text-brand-dark"}`} style={prodSrc === p.label ? { background: catColor(p.label) } : undefined}>
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: catColor(p.label) }} />{p.label} · {czk(p.total)}
                              </button>
                            ))}
                          </div>
                          {products.length > 1 && (
                            <div className="flex h-3 w-full overflow-hidden rounded-full" title="Podíl produktů">
                              {products.map((p) => <div key={p.label} style={{ width: `${p.total / grandTotal * 100}%`, background: catColor(p.label) }} />)}
                            </div>
                          )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                          {shownProducts.map((p) => (
                            <div key={p.label} className="rounded-xl border border-gray-100 p-3 text-center">
                              <div className="flex items-center justify-center gap-1.5 truncate text-[11px] font-semibold uppercase tracking-wide text-gray-400"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: catColor(p.label) }} />{p.label}</div>
                              <div className="mt-1 text-lg font-bold text-brand-dark">{czk(p.total)}</div>
                              <div className="text-[11px] text-gray-400">{Math.round(p.total / grandTotal * 100)} % skupinovek</div>
                            </div>
                          ))}
                        </div>
                        {!prodSrc && clientRows.length > 0 && (
                          <div className="rounded-xl border border-gray-100 p-4">
                            <h4 className="mb-1 text-sm font-semibold text-brand-dark">Tržba po klientech (napříč produkty)</h4>
                            <p className="mb-3 text-[11px] text-gray-400">Kolik každý platí celkem za skupinovky; barvy ukazují za co (kruháč, PPT, workshop…).</p>
                            <div className="space-y-2.5">
                              {clientRows.slice(0, 15).map((c) => (
                                <div key={c.name}>
                                  <div className="flex items-center gap-3 text-sm">
                                    <span className="w-32 shrink-0 truncate">{c.name}</span>
                                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-100">
                                      <div className="flex h-full" style={{ width: `${c.total / maxCR * 100}%` }}>
                                        {c.prods.map(([lbl, v]) => <div key={lbl} style={{ width: `${v / c.total * 100}%`, background: catColor(lbl) }} title={`${lbl}: ${czk(v)}`} />)}
                                      </div>
                                    </div>
                                    <span className="w-24 shrink-0 text-right font-semibold text-brand-dark">{czk(c.total)}</span>
                                  </div>
                                  {c.prods.length > 1 && (
                                    <div className="ml-32 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-400">
                                      {c.prods.map(([lbl, v]) => <span key={lbl} className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: catColor(lbl) }} />{lbl} {czk(v)}</span>)}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {shownProducts.map((p) => {
                          const byClient = new Map<string, number>();
                          for (const l of p.lines) { const who = resolveGroup(l.client); byClient.set(who, (byClient.get(who) ?? 0) + l.amount); }
                          const top = [...byClient.entries()].sort((a, b) => b[1] - a[1]);
                          const maxC = Math.max(1, ...top.map(([, v]) => v));
                          const uniq = byClient.size;
                          const byMonth = new Map<string, number>();
                          for (const l of p.lines) byMonth.set(l.date.slice(0, 7), (byMonth.get(l.date.slice(0, 7)) ?? 0) + l.amount);
                          const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
                          const maxM = Math.max(1, ...months.map(([, v]) => v));
                          return (
                            <div key={p.label} className="rounded-xl border border-gray-100 p-4">
                              <div className="mb-3 flex flex-wrap items-center gap-3">
                                <h4 className="text-sm font-semibold text-brand-dark">{p.label}</h4>
                                <span className="text-xs text-gray-400">{czk(p.total)} · {p.lines.length}× účast · {uniq} plátců · ⌀ {czk(Math.round(p.total / Math.max(1, uniq)))}/plátce</span>
                              </div>
                              <div className="grid gap-6 md:grid-cols-2">
                                <div>
                                  <div className="mb-1 text-xs font-semibold text-gray-400">Top plátci (rodiny)</div>
                                  <div className="space-y-1.5">
                                    {top.slice(0, 6).map(([name, val]) => (
                                      <div key={name} className="flex items-center gap-3 text-sm">
                                        <span className="w-28 shrink-0 truncate">{name}</span>
                                        <div className="flex-1"><Bar val={val} max={maxC} color={catColor(p.label)} /></div>
                                        <span className="w-20 shrink-0 text-right font-semibold text-brand-dark">{czk(val)}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div>
                                  <div className="mb-1 text-xs font-semibold text-gray-400">Tržba po měsících</div>
                                  <div className="space-y-1.5">
                                    {months.map(([mk, val]) => (
                                      <div key={mk} className="flex items-center gap-3 text-sm">
                                        <span className="w-20 shrink-0 capitalize text-gray-500">{monthLabelCs(mk)}</span>
                                        <div className="flex-1"><Bar val={val} max={maxM} color={catColor(p.label)} /></div>
                                        <span className="w-20 shrink-0 text-right font-semibold text-brand-dark">{czk(val)}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })() : (() => {
                    const allIndLines = lessonLines.filter((l) => (l.kind === "staly" || l.kind === "lekce" || l.kind === "web") && l.amount > 0 && inPeriod(l.date));
                    if (allIndLines.length === 0) return <p className="text-sm text-gray-400">Zatím nejsou žádné individuální lekce k analýze.</p>;
                    // Zdroje příjmu (fitness lekce, masáže, online konzultace…) – barevně.
                    const indSrcMap = new Map<string, number>();
                    for (const l of allIndLines) { const k = l.svcLabel || "Lekce"; indSrcMap.set(k, (indSrcMap.get(k) ?? 0) + l.amount); }
                    const indSources = [...indSrcMap.entries()].map(([label, val]) => ({ label, val, color: catColor(label) })).sort((a, b) => b.val - a.val);
                    const indGrand = Math.max(1, indSources.reduce((s, x) => s + x.val, 0));
                    const indLines = prodSrc && indSrcMap.has(prodSrc) ? allIndLines.filter((l) => (l.svcLabel || "Lekce") === prodSrc) : allIndLines;
                    // Barva grafů: konkrétní služba → její barva; „Vše" → neutrální značková modrá.
                    const barColor = prodSrc && indSrcMap.has(prodSrc) ? catColor(prodSrc) : "#1976FF";
                    const total = indLines.reduce((s, l) => s + l.amount, 0);
                    const count = indLines.length;
                    const avg = Math.round(total / count);
                    const dts = indLines.map((l) => l.date).filter(Boolean).sort();
                    const periodFrom = dts[0]; const periodTo = dts[dts.length - 1];
                    // Top plátci podle tržby – sdruženo do fakturačních rodin (resolveGroup)
                    const byClient = new Map<string, number>();
                    const cntClient = new Map<string, number>();
                    for (const l of indLines) { const who = resolveGroup(l.client); byClient.set(who, (byClient.get(who) ?? 0) + l.amount); cntClient.set(who, (cntClient.get(who) ?? 0) + 1); }
                    const topClients = [...byClient.entries()].sort((a, b) => b[1] - a[1]);
                    const maxClient = Math.max(1, ...topClients.map(([, v]) => v));
                    const top3Share = Math.round(topClients.slice(0, 3).reduce((s, [, v]) => s + v, 0) / total * 100);
                    // Dny v týdnu
                    const byWd = Array(7).fill(0) as number[];
                    for (const l of indLines) byWd[new Date(l.date + "T00:00:00").getDay()] += l.amount;
                    const maxWd = Math.max(1, ...byWd);
                    // Měsíce (posledních 12)
                    const byMonth = new Map<string, number>();
                    for (const l of indLines) byMonth.set(l.date.slice(0, 7), (byMonth.get(l.date.slice(0, 7)) ?? 0) + l.amount);
                    const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
                    const maxMonth = Math.max(1, ...months.map(([, v]) => v));
                    // Zrušené hodiny (recCancels → klient přes recurring)
                    const recById = new Map(recurring.map((r) => [r.id, (r.client_name ?? "?") as string]));
                    const cancelsByClient = new Map<string, number>();
                    for (const c of recCancels) { const n = recById.get(c.recurring_id); if (n) cancelsByClient.set(n, (cancelsByClient.get(n) ?? 0) + 1); }
                    const topCancels = [...cancelsByClient.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
                    const recClients = [...new Set(recurring.map((r) => r.client_name).filter((n): n is string => !!n && n.trim().length > 0))];
                    const reliable = recClients.filter((n) => !cancelsByClient.get(n)).sort((a, b) => a.localeCompare(b, "cs"));
                    return (
                      <div className="space-y-6">
                        <p className="text-xs text-gray-400">Za období <strong>{
                          analPeriod === "all" ? "celá doba"
                          : analPeriod === "months"
                            ? (analMonths.length === 0 ? "žádné měsíce"
                              : analMonths.length <= 3
                                ? [...analMonths].sort().map((m) => new Date(m + "-01T00:00:00").toLocaleDateString("cs-CZ", { month: "long", year: "numeric" })).join(", ")
                                : `${analMonths.length} vybraných měsíců`)
                            : `${pFrom ? fmtCzDate(pFrom) : "—"} – ${fmtCzDate(pTo === "9999-12-31" ? todayKeyP : pTo)}`
                        }</strong>. Tržba je sdružená podle <strong>fakturační rodiny</strong> (plátce) a bere reálné ceny z fakturace.</p>

                        {/* Zdroje příjmu – barevně, klik = zobrazit jen jeden */}
                        <div>
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            <button type="button" onClick={() => setProdSrc(null)} className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${!prodSrc ? "bg-brand-dark text-white" : "bg-gray-100 text-gray-500 hover:text-brand-dark"}`}>Vše</button>
                            {indSources.map((s) => (
                              <button key={s.label} type="button" onClick={() => setProdSrc(prodSrc === s.label ? null : s.label)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${prodSrc === s.label ? "text-white" : "bg-gray-100 text-gray-600 hover:text-brand-dark"}`} style={prodSrc === s.label ? { background: s.color } : undefined}>
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />{s.label} · {czk(s.val)}
                              </button>
                            ))}
                          </div>
                          {indSources.length > 1 && (
                            <div className="flex h-3 w-full overflow-hidden rounded-full" title="Podíl jednotlivých zdrojů">
                              {indSources.map((s) => <div key={s.label} style={{ width: `${s.val / indGrand * 100}%`, background: s.color }} />)}
                            </div>
                          )}
                        </div>

                        {/* Souhrn */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[["Tržba celkem", czk(total)], ["Počet lekcí", `${count}×`], ["Průměr na lekci", czk(avg)], ["Top 3 klienti", `${top3Share} % tržby`]].map(([l, v]) => (
                            <div key={l} className="rounded-xl border border-gray-100 p-3 text-center">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{l}</div>
                              <div className="mt-1 text-lg font-bold text-brand-dark">{v}</div>
                            </div>
                          ))}
                        </div>
                        {top3Share >= 50 && <p className="-mt-2 text-xs text-amber-600">⚠️ Víc než polovinu tržby dělají 3 klienti — kdyby někdo odešel, citelně to zabolí. Vyplatí se získávat nové.</p>}

                        {/* Top klienti */}
                        <div>
                          <h4 className="mb-2 text-sm font-semibold text-brand-dark">Kdo ti vydělá nejvíc</h4>
                          <div className="space-y-1.5">
                            {topClients.slice(0, 10).map(([name, val]) => (
                              <div key={name} className="flex items-center gap-3 text-sm">
                                <span className="w-32 shrink-0 truncate">{name}</span>
                                <div className="flex-1"><Bar val={val} max={maxClient} color={barColor} /></div>
                                <span className="w-24 shrink-0 text-right font-semibold text-brand-dark">{czk(val)}</span>
                                <span className="w-16 shrink-0 text-right text-xs text-gray-400">{cntClient.get(name)}× · {Math.round(val / total * 100)} %</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Den v týdnu + měsíce */}
                        <div className="grid gap-6 md:grid-cols-2">
                          <div>
                            <h4 className="mb-2 text-sm font-semibold text-brand-dark">Který den vyděláváš nejvíc</h4>
                            <div className="space-y-1.5">
                              {wdIdx.map((d, i) => (
                                <div key={d} className="flex items-center gap-3 text-sm">
                                  <span className="w-8 shrink-0 text-gray-500">{WD[i]}</span>
                                  <div className="flex-1"><Bar val={byWd[d]} max={maxWd} color={barColor} /></div>
                                  <span className="w-24 shrink-0 text-right font-semibold text-brand-dark">{czk(byWd[d])}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <h4 className="mb-2 text-sm font-semibold text-brand-dark">Tržba po měsících</h4>
                            <div className="space-y-1.5">
                              {months.map(([mk, val]) => (
                                <div key={mk} className="flex items-center gap-3 text-sm">
                                  <span className="w-20 shrink-0 text-gray-500 capitalize">{monthLabelCs(mk)}</span>
                                  <div className="flex-1"><Bar val={val} max={maxMonth} color={barColor} /></div>
                                  <span className="w-24 shrink-0 text-right font-semibold text-brand-dark">{czk(val)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Zrušené hodiny */}
                        <div className="grid gap-6 md:grid-cols-2">
                          <div>
                            <h4 className="mb-2 text-sm font-semibold text-brand-dark">Kdo ti nejvíc ruší hodiny</h4>
                            {topCancels.length === 0 ? (
                              <p className="text-sm text-gray-400">Zatím žádné zrušené termíny v datech.</p>
                            ) : (
                              <div className="space-y-1">
                                {topCancels.slice(0, 10).map(([name, v]) => (
                                  <div key={name} className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-1.5 text-sm">
                                    <span className="truncate">{name}</span>
                                    <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{v}× zrušeno</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div>
                            <h4 className="mb-2 text-sm font-semibold text-brand-dark">Spolehliví (neruší)</h4>
                            {reliable.length === 0 ? (
                              <p className="text-sm text-gray-400">—</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {reliable.map((name) => (
                                  <span key={name} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{name}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                </div>
              );
            })()}

            {finView === "nedoplatky" && (() => {
              const todayKey = new Date().toLocaleDateString("sv-SE");
              const czk = (n: number) => n.toLocaleString("cs-CZ") + " Kč";
              const unpaid = invoices.filter((i) => i.status !== "paid" && i.status !== "storno").sort((a, b) => (a.due_on || "").localeCompare(b.due_on || ""));
              const overdue = unpaid.filter((i) => i.due_on && i.due_on < todayKey);
              const pending = unpaid.filter((i) => !(i.due_on && i.due_on < todayKey));
              const sum = (arr: InvoiceRow[]) => arr.reduce((s, i) => s + i.amount, 0);
              const daysOver = (due: string) => Math.max(0, Math.floor((Date.now() - new Date(due + "T00:00:00").getTime()) / 86400000));
              const daysTo = (due: string) => Math.max(0, Math.ceil((new Date(due + "T00:00:00").getTime() - Date.now()) / 86400000));
              const card = (inv: InvoiceRow, over: boolean) => (
                <div key={inv.id} className="rounded-xl border border-gray-100 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-brand-dark">{inv.payer_name}</span>
                    {over ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">{inv.due_on ? daysOver(inv.due_on) : 0} dní po splatnosti</span>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">{inv.due_on ? `splatnost za ${daysTo(inv.due_on)} dní` : "bez splatnosti"}</span>
                    )}
                    <span className="text-xs text-gray-400">#{inv.number} · <span className="capitalize">{monthLabelCs(inv.month)}</span>{inv.due_on ? ` · splatnost ${fmtCzDate(inv.due_on)}` : ""}</span>
                    <span className="ml-auto font-semibold text-brand-dark">{czk(inv.amount)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                    <a href={`/faktura/${inv.token}`} target="_blank" rel="noreferrer" className="text-blue-600 underline">Náhled faktury ↗</a>
                    {inv.email ? (
                      <button type="button" disabled={invBusy} onClick={() => sendReminder(inv)} className="font-semibold text-amber-700 hover:underline disabled:opacity-40">⏳ Poslat upomínku</button>
                    ) : (
                      <span className="text-xs text-red-500">chybí e-mail</span>
                    )}
                    {deliveryBadges(inv)}
                    <label className="ml-auto inline-flex items-center gap-1.5 text-gray-600">
                      <input type="checkbox" checked={false} onChange={(e) => setInvoicePaid(inv, e.target.checked)} /> zaplaceno
                    </label>
                  </div>
                </div>
              );
              return (
                <div>
                  <p className="text-sm text-gray-500 mb-4">Všechny <strong>nezaplacené</strong> faktury. Nahoře vidíš, kolik ti celkem dluží a kolik z toho je už <strong>po splatnosti</strong>. Jakmile klikneš „zaplaceno", faktura odsud sama zmizí.</p>
                  {unpaid.length === 0 ? (
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">🎉 Všechno zaplacené. Žádné nedoplatky.</div>
                  ) : (
                    <>
                      <div className="mb-5 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Nezaplaceno celkem</div>
                          <div className="text-2xl font-bold text-amber-700">{czk(sum(unpaid))}</div>
                          <div className="text-xs text-amber-700/80">{unpaid.length}× faktura</div>
                        </div>
                        <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-red-700">Z toho po splatnosti</div>
                          <div className="text-2xl font-bold text-red-700">{czk(sum(overdue))}</div>
                          <div className="text-xs text-red-700/80">{overdue.length}× faktura</div>
                        </div>
                      </div>
                      {overdue.length > 0 && (
                        <div className="mb-5">
                          <h4 className="mb-2 text-sm font-semibold text-red-700">⏰ Po splatnosti</h4>
                          <div className="space-y-2">{overdue.map((inv) => card(inv, true))}</div>
                        </div>
                      )}
                      {pending.length > 0 && (
                        <div>
                          <h4 className="mb-2 text-sm font-semibold text-brand-dark">Čeká na úhradu</h4>
                          <div className="space-y-2">{pending.map((inv) => card(inv, false))}</div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            {finView === "cenik" && (() => {
              const svcOverrideNames = Array.from(new Set([
                ...lessonLines.filter((l) => l.svc === cenikSvc).map((l) => l.client),
                ...clientPrices.filter((p) => p.service_key === cenikSvc).map((p) => p.client_name),
              ].filter((n) => n && n.trim()))).sort((a, b) => a.localeCompare(b, "cs"));
              const ovOf = (client: string) => clientPrices.find((p) => p.client_name === client && p.service_key === cenikSvc)?.price;
              const curSvc = serviceCatalog.find((s) => s.key === cenikSvc);
              return (
              <div className="space-y-6">
                {/* Ceník služeb */}
                <div>
                  <p className="text-sm text-gray-500 mb-3">Co nabízíš a za kolik (cena je vždy <strong>za jednu lekci</strong>). Cena odtud se použije ve fakturaci. <strong>0 Kč</strong> = ber cenu zadanou u konkrétní lekce/bloku. Účtování: <strong>za každou lekci</strong> = platí se každá lekce ze soupisky; <strong>celý měsíc</strong> = kdo přišel aspoň 1× za měsíc (kruháč), zaplatí všechny lekce měsíce, kdo nepřišel, nic; <strong>za návštěvu</strong> = platí se přesně kolikrát přišel (dle docházky) – pro nepravidelné (Anička ve skupince).</p>
                  <div className="space-y-2">
                    {serviceCatalog.map((s) => (
                      <div key={s.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-gray-100 p-3 sm:grid-cols-[1.4fr_1fr_0.8fr_0.9fr_auto] sm:items-center">
                        <div>
                          <input type="text" defaultValue={s.admin_label ?? s.label} onBlur={(e) => { const v = e.target.value.trim(); const cur = s.admin_label ?? s.label; if (v && v !== cur) saveCatalogField(s.key, s.admin_label != null ? { admin_label: v } : { label: v }); }} className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm font-semibold" />
                          {s.admin_label != null && <p className="mt-0.5 text-[10px] text-gray-400">na faktuře: {s.label}</p>}
                        </div>
                        <input type="text" defaultValue={s.intro_term ?? ""} placeholder="výraz do věty" title="Jak se služba napíše v úvodní větě (např. 'fitness tréninky')" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (s.intro_term ?? "")) saveCatalogField(s.key, { intro_term: v }); }} className="rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                        <div className="flex items-center gap-1">
                          <input type="number" defaultValue={s.price} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== s.price) saveCatalogField(s.key, { price: v }); }} className="w-20 rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                          <span className="text-xs text-gray-400">Kč</span>
                        </div>
                        <select defaultValue={s.bill_mode} onChange={(e) => saveCatalogField(s.key, { bill_mode: e.target.value })} className="rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm" title="Jak se účtuje">
                          <option value="per_lesson">za každou lekci</option>
                          <option value="monthly">celý měsíc (když přišel)</option>
                          <option value="per_attendance">za návštěvu (dle docházky)</option>
                        </select>
                        <label className="flex items-center gap-1.5 text-xs text-gray-500" title="Zobrazit při zadávání lekce / počítat ve fakturaci">
                          <input type="checkbox" checked={s.active} onChange={(e) => saveCatalogField(s.key, { active: e.target.checked })} /> aktivní
                        </label>
                      </div>
                    ))}
                  </div>
                  {/* Přidat novou službu / produkt (např. workshop) */}
                  <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-gray-300 p-3">
                    <div className="min-w-[150px] flex-1">
                      <label className="block text-[11px] text-gray-400 mb-0.5">Nová služba / produkt</label>
                      <input value={newSvcLabel} onChange={(e) => setNewSvcLabel(e.target.value)} placeholder="např. Workshop" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                    </div>
                    <div className="min-w-[140px] flex-1">
                      <label className="block text-[11px] text-gray-400 mb-0.5">Výraz do věty</label>
                      <input value={newSvcTerm} onChange={(e) => setNewSvcTerm(e.target.value)} placeholder="např. workshopy" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                    </div>
                    <div className="w-24">
                      <label className="block text-[11px] text-gray-400 mb-0.5">Cena/lekci</label>
                      <input type="number" value={newSvcPrice} onChange={(e) => setNewSvcPrice(e.target.value)} placeholder="Kč" className="w-full rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                    </div>
                    <button type="button" disabled={!newSvcLabel.trim()} onClick={() => addService()} className="rounded-md bg-brand-dark px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">+ Přidat</button>
                  </div>
                </div>

                {/* Kdo je v které úrovni individuální lekce */}
                {(() => {
                  // Úroveň klienta = podle lekce platné OD 1. 1. 2027 (budoucí), ne podle ukončené prosincové.
                  const indNames = (key: string) => Array.from(new Set(
                    recurring.filter((r) =>
                      r.active && (!r.until || r.until >= LEVEL_ROLLOVER) &&
                      (r.service_key || "fitness") === key && r.client_name?.trim()
                    ).map((r) => r.client_name)
                  )).sort((a, b) => a.localeCompare(b, "cs"));
                  return (
                    <div className="rounded-xl border border-brand-blue/20 bg-brand-light/40 p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-brand-dark">Kdo je v které úrovni</p>
                        <button type="button" onClick={prefillLevels} className="rounded-md bg-brand-dark px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90">✨ Předvyplnit podle doporučení</button>
                      </div>
                      <p className="mb-3 text-[11px] text-gray-500">Zařazení nastaví cenu <strong>pravidelných</strong> individuálních lekcí <strong>od 1. 1. 2027</strong> (stálý 1200 · kruháč 1000 · nový 1500). Prosinec 2026 a dřív <strong>zůstává beze změny</strong> – starší ceny se nepřepisují. Aničku (zdarma) a jednorázové slevy řeš dole v „Individuální ceny".</p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {IND_LEVELS.map((lvl) => {
                          const names = indNames(lvl.key);
                          return (
                            <div key={lvl.key} className="rounded-lg border border-gray-100 bg-white p-3">
                              <p className="text-sm font-semibold text-brand-dark">{lvl.short}</p>
                              <p className="mb-2 text-[11px] text-gray-400">{lvl.hint}</p>
                              {names.length === 0 ? (
                                <p className="text-[11px] text-gray-400">Zatím nikdo.</p>
                              ) : (
                                <ul className="space-y-1.5">
                                  {names.map((nm) => (
                                    <li key={nm} className="flex items-center justify-between gap-1.5 text-xs">
                                      <span className="min-w-0 flex-1 truncate text-brand-dark">{nm}</span>
                                      <select
                                        value={lvl.key}
                                        onChange={(e) => { if (e.target.value !== lvl.key) setClientLevel(nm, e.target.value); }}
                                        className="shrink-0 rounded border border-gray-200 bg-white px-1 py-0.5 text-[11px]"
                                        title="Přeřadit do jiné úrovně"
                                      >
                                        {IND_LEVELS.map((o) => <option key={o.key} value={o.key}>{o.short}</option>)}
                                      </select>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Individuální ceny (slevy) */}
                <div>
                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-400">Individuální ceny (slevy)</p>
                  <p className="text-sm text-gray-500 mb-3">Vyber službu a nastav cenu konkrétnímu člověku. Prázdné pole = platí ceníková cena{curSvc ? ` (${curSvc.price} Kč)` : ""}.</p>
                  <select value={cenikSvc} onChange={(e) => setCenikSvc(e.target.value)} className="mb-3 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm min-w-[220px]">
                    {serviceCatalog.map((s) => <option key={s.key} value={s.key}>{s.admin_label ?? s.label}</option>)}
                  </select>

                  {/* Změny ceny v čase (od data) */}
                  <div className="mb-4 rounded-lg bg-gray-50 p-3">
                    <p className="text-xs font-semibold text-brand-dark mb-1">Změna ceny od data (např. přechod do haly)</p>
                    <p className="text-[11px] text-gray-400 mb-2">Lekce před datem se počítají starou cenou ({curSvc?.price ?? 0} Kč), od data novou. Platí pro všechny (kromě individuálních slev níže).</p>
                    {priceHistory.filter((p) => p.service_key === cenikSvc).sort((a, b) => a.from_date.localeCompare(b.from_date)).map((p) => (
                      <div key={p.from_date} className="flex items-center gap-2 text-sm py-0.5">
                        <span className="text-gray-500">od {new Date(p.from_date + "T00:00:00").toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })}</span>
                        <span className="font-semibold text-brand-dark">{p.price} Kč</span>
                        <button type="button" onClick={() => delPriceChange(cenikSvc, p.from_date)} className="text-gray-300 hover:text-red-500" title="Smazat změnu"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    ))}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <DatePicker value={pcDate} onChange={setPcDate} />
                      <input type="number" value={pcPrice} onChange={(e) => setPcPrice(e.target.value)} placeholder="nová cena Kč" className="w-28 rounded-md border border-gray-200 px-2 py-1.5 text-sm" />
                      <button type="button" disabled={!pcDate || pcPrice.trim() === ""} onClick={() => { addPriceChange(cenikSvc, pcDate, Number(pcPrice)); setPcDate(""); setPcPrice(""); }} className="rounded-md bg-brand-dark px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">Přidat změnu</button>
                    </div>
                  </div>

                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-400">Cena konkrétním lidem</p>
                  <div className="space-y-1.5">
                    {svcOverrideNames.length === 0 && <p className="text-xs text-gray-400">Zatím nikdo s touto službou. Přidej jméno níže, nebo se lidé objeví, jakmile budou mít lekci.</p>}
                    {svcOverrideNames.map((nm) => (
                      <div key={nm} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5 text-sm">
                        <span className="flex-1">{nm}</span>
                        <input
                          type="number"
                          defaultValue={ovOf(nm) ?? ""}
                          placeholder={`${curSvc?.price ?? 0}`}
                          onBlur={(e) => { const raw = e.target.value.trim(); const v = raw === "" ? null : Number(raw); if ((v ?? null) !== (ovOf(nm) ?? null)) setClientPrice(nm, cenikSvc, v != null && Number.isFinite(v) ? v : null); }}
                          className="w-24 rounded-md border border-gray-200 px-2 py-1.5"
                        />
                        <span className="text-xs text-gray-400">Kč</span>
                      </div>
                    ))}
                  </div>
                  {/* Přidat člověka ručně */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="text" list="bill-names" value={cenikNewName} onChange={(e) => setCenikNewName(e.target.value)} placeholder="Přidat jméno…" className="rounded-md border border-gray-200 px-3 py-2 text-sm" />
                    <button type="button" disabled={!cenikNewName.trim()} onClick={() => { const nm = cenikNewName.trim(); if (nm) { setClientPrice(nm, cenikSvc, curSvc?.price ?? 0); setCenikNewName(""); } }} className="rounded-md bg-brand-dark px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">Přidat cenu</button>
                  </div>
                </div>
              </div>
              );
            })()}

            {/* ARCHIV – historie lekcí podle klienta */}
            {finView === "archiv" && (
              <div>
                <p className="text-sm text-gray-500 mb-4">Vyber klienta a uvidíš všechny jeho lekce po měsících (data + částky), včetně součtu.</p>
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-brand-dark mb-1">Klient</label>
                  <select value={archClient} onChange={(e) => setArchClient(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white min-w-[220px]">
                    <option value="">— vyber klienta —</option>
                    {archClients.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                {!archClient ? null : archLines.length === 0 ? (
                  <p className="text-sm text-gray-400">Žádné lekce.</p>
                ) : (
                  <>
                    <div className="mb-4 inline-block rounded-lg bg-green-50 px-4 py-2">
                      <p className="text-[11px] text-green-700 font-semibold uppercase tracking-wide">Celkem za celou dobu</p>
                      <p className="text-xl font-bold text-green-800">{archTotal.toLocaleString("cs-CZ")} Kč</p>
                    </div>
                    <div className="space-y-4">
                      {[...archByMonth.entries()].map(([mk, lns]) => {
                        const sub = lns.reduce((s, x) => s + x.amount, 0);
                        const ml = new Date(mk + "-01T00:00:00").toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
                        return (
                          <div key={mk} className="rounded-xl border border-gray-100 overflow-hidden">
                            <div className="flex items-center justify-between gap-2 bg-gray-50 px-4 py-2">
                              <span className="font-semibold text-brand-dark capitalize">{ml}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-sm font-bold text-green-700">{sub.toLocaleString("cs-CZ")} Kč</span>
                                <button type="button" onClick={() => openInvoice(archClient, lns.map((l) => ({ date: l.date, what: l.what, amount: l.amount })), 1, mk)} className="inline-flex items-center gap-1 rounded-md bg-brand-dark px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90">
                                  <Receipt className="h-3.5 w-3.5" /> Fakturu
                                </button>
                              </div>
                            </div>
                            <div className="divide-y divide-gray-50">
                              {lns.map((ln, i) => (
                                <div key={i} className="flex items-center gap-2 px-4 py-2 text-sm">
                                  <span className="capitalize text-gray-600 w-40 shrink-0">{fmtDateCs(ln.date)}</span>
                                  <span className="text-gray-400 w-12 shrink-0">{ln.time}</span>
                                  <span className="text-gray-600 truncate flex-1">{ln.what}</span>
                                  <span className="font-semibold text-brand-dark shrink-0">{ln.amount.toLocaleString("cs-CZ")} Kč</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
          );
        })()}

        {tab === "recenze" && (
        <section className="card p-6 mt-8">
          <h2 className="text-lg font-semibold text-brand-dark mb-1">
            Recenze <span className="text-gray-400 font-normal">({reviews.length})</span>
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Přidej recenzi (zobrazí se hned). Návrhy od členů se objeví jako neschválené – schválíš je tlačítkem.
          </p>

          {/* Seznam (přetažením změníš pořadí zobrazení na webu) */}
          {reviews.length > 0 && (
            <div className="space-y-2 mb-6">
              <p className="text-xs text-gray-400">Pořadí změníš přetažením za úchyt vlevo.</p>
              {reviews.map((r, i) => (
                <div
                  key={r.id}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleReviewDrop(i)}
                  onDragEnd={() => setDragIdx(null)}
                  className={`flex items-start gap-3 rounded-lg border p-3 ${dragIdx === i ? "border-brand-blue bg-brand-light/40" : "border-gray-100"}`}
                >
                  <span
                    className="mt-0.5 cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500"
                    title="Přetáhni pro změnu pořadí"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-brand-dark">
                      {r.author_name}{r.place ? ` · ${r.place}` : ""}{" "}
                      <span className="text-amber-500">{"★".repeat(r.rating)}</span>
                      {!r.approved && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">čeká na schválení</span>
                      )}
                    </p>
                    <p className="text-xs text-gray-600 mt-1">{r.text}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReviewApproved(r.id, r.approved)}
                      className={`text-xs font-semibold ${r.approved ? "text-gray-400 hover:text-gray-600" : "text-emerald-600 hover:text-emerald-700"}`}
                    >
                      {r.approved ? "Skrýt" : "Schválit"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReview(r.id)}
                      className="text-xs font-semibold text-red-500 hover:text-red-700"
                    >
                      Smazat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Přidat recenzi */}
          <form onSubmit={addReview} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminInput label="Jméno *" value={rvName} onChange={setRvName} placeholder="Jan N." required />
            <AdminInput label="Obec" value={rvPlace} onChange={setRvPlace} placeholder="Dobřichovice" />
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Hodnocení</label>
              <select
                value={rvRating}
                onChange={(e) => setRvRating(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm bg-white"
              >
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">Text recenze *</label>
              <textarea
                value={rvText}
                onChange={(e) => setRvText(e.target.value)}
                rows={3}
                required
                className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm resize-none"
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary text-sm">Přidat recenzi</button>
            </div>
          </form>
        </section>
        )}

        {tab === "produkty" && (
        <section className="card p-6 mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
            <h2 className="text-lg font-semibold text-brand-dark">
              Produkty <span className="text-gray-400 font-normal">({products.length})</span>
            </h2>
            <Link href="/produkty" className="text-xs font-semibold text-brand-blue hover:underline">
              Otevřít stránku /produkty →
            </Link>
          </div>
          <p className="text-sm text-gray-500 mb-5">
            Tady upravíš dlaždice na stránce Produkty. Zveřejní se jen produkty se zapnutým „Zveřejnit". Menší pořadí = dřív. Pole „Slug" vyplň jen u produktu s vlastní detailní stránkou (např. <code className="text-xs">pohybovy-audit</code>).
          </p>

          {products.length > 0 && (
            <div className="space-y-2 mb-6">
              {products.map((p) => {
                const tone = PRODUCT_ACCENTS[p.accent] ?? PRODUCT_ACCENTS.blue;
                return (
                  <div key={p.id} className="flex items-start gap-3 rounded-lg border border-gray-100 p-3">
                    <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone.bg} ${tone.icon}`}>
                      <Package className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-brand-dark">
                        {p.name}
                        {p.price ? <span className="ml-2 text-xs font-medium text-gray-500">{p.price}</span> : null}
                        {!p.published && (
                          <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">skryté</span>
                        )}
                        <span className="ml-2 text-[11px] text-gray-300">#{p.position}</span>
                      </p>
                      {p.tagline && <p className="text-xs font-medium text-brand-blue">{p.tagline}</p>}
                      {p.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{p.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => editProduct(p)} className="text-xs font-semibold text-brand-blue hover:text-brand-dark">Upravit</button>
                      <button type="button" onClick={() => toggleProductPublished(p.id, p.published)} className={`text-xs font-semibold ${p.published ? "text-gray-400 hover:text-gray-600" : "text-emerald-600 hover:text-emerald-700"}`}>
                        {p.published ? "Skrýt" : "Zveřejnit"}
                      </button>
                      <button type="button" onClick={() => deleteProduct(p.id)} className="text-xs font-semibold text-red-500 hover:text-red-700">Smazat</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={saveProduct} className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-gray-100 pt-5">
            <p className="sm:col-span-2 text-sm font-semibold text-brand-dark">
              {prEditId ? "Upravit produkt" : "Přidat produkt"}
            </p>
            <AdminInput label="Název *" value={prName} onChange={setPrName} placeholder="Pohybový audit" required />
            <AdminInput label="Cena (volný text)" value={prPrice} onChange={setPrPrice} placeholder="od 2 900 Kč – prázdné = Brzy" />
            <AdminInput label="Podtitulek" value={prTagline} onChange={setPrTagline} placeholder="Najdi příčinu, ne jen symptom" />
            <AdminInput label="Slug detailu (nepovinné)" value={prSlug} onChange={setPrSlug} placeholder="pohybovy-audit" />
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1">Barva dlaždice</label>
              <select value={prAccent} onChange={(e) => setPrAccent(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm bg-white">
                <option value="blue">Modrá</option>
                <option value="violet">Fialová</option>
                <option value="amber">Oranžová</option>
                <option value="emerald">Zelená</option>
                <option value="rose">Růžová</option>
              </select>
            </div>
            <AdminInput label="Pořadí (menší = dřív)" type="number" value={prPosition} onChange={setPrPosition} placeholder="0" />
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
              <textarea value={prDesc} onChange={(e) => setPrDesc(e.target.value)} rows={3} className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm resize-none" placeholder="Komplexní pohybová diagnostika, osobní plán…" />
            </div>
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-brand-dark">
              <input type="checkbox" checked={prPublished} onChange={(e) => setPrPublished(e.target.checked)} className="h-4 w-4 rounded border-gray-300 text-brand-blue" />
              Zveřejnit na stránce /produkty
            </label>
            <div className="sm:col-span-2 flex items-center gap-3">
              <button type="submit" className="btn-primary text-sm">{prEditId ? "Uložit změny" : "Přidat produkt"}</button>
              {prEditId && (
                <button type="button" onClick={resetProductForm} className="text-sm font-semibold text-gray-400 hover:text-gray-600">Zrušit úpravu</button>
              )}
            </div>
          </form>
        </section>
        )}

        {tab === "newsletter" && (
        <section className="card p-6 mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
            <h2 className="text-lg font-semibold text-brand-dark">
              Odběratelé newsletteru <span className="text-gray-400 font-normal">({subscribers.length})</span>
            </h2>
            {subscribers.length > 0 && (
              <button
                type="button"
                onClick={copyEmails}
                className="text-xs font-semibold text-brand-blue hover:underline"
              >
                Zkopírovat všechny e-maily
              </button>
            )}
          </div>
          <p className="text-sm text-gray-500 mb-5">
            E-maily lidí, kteří se přihlásili k odběru novinek.
          </p>

          {subscribers.length === 0 ? (
            <p className="text-sm text-gray-400">Zatím žádní odběratelé.</p>
          ) : (
            <div className="space-y-2">
              {subscribers.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                  <span className="text-sm text-brand-dark truncate">{s.email}</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-gray-400">
                      {new Date(s.created_at).toLocaleDateString("cs-CZ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteSubscriber(s.id)}
                      className="text-xs font-semibold text-red-500 hover:text-red-700"
                    >
                      Odhlásit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        )}

        {tab === "pruvodce" && (
        <section className="card p-6 mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
            <h2 className="text-lg font-semibold text-brand-dark">
              Onboarding průvodce <span className="text-gray-400 font-normal">({onbSteps.length} kroků)</span>
            </h2>
            <button type="button" onClick={() => window.dispatchEvent(new Event("pd-onboarding-start"))} className="text-xs font-semibold text-brand-blue hover:underline">
              Spustit náhled
            </button>
          </div>
          <p className="text-sm text-gray-500 mb-5">
            Kroky, kterými projde nový člen po prvním přihlášení. U každého nahraj obrázek (screenshot stránky) a klikni do něj, kde se má objevit kroužek.
          </p>

          {/* Seznam kroků */}
          {onbSteps.length > 0 && (
            <div className="space-y-2 mb-6">
              {onbSteps.map((s, idx) => (
                <div key={s.id} className="flex items-center gap-3 rounded-lg border border-gray-100 p-2.5">
                  <span className="w-5 shrink-0 text-center text-sm font-bold text-gray-400">{idx + 1}.</span>
                  {s.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.image_url} alt="" className="h-10 w-16 shrink-0 rounded object-cover ring-1 ring-gray-200" />
                  ) : (
                    <span className="h-10 w-16 shrink-0 rounded bg-gray-100" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-dark">{s.title}</span>
                  <div className="flex shrink-0 items-center gap-1.5 text-xs">
                    <button onClick={() => moveStep(s.id, -1)} className="rounded border border-gray-200 px-1.5 py-0.5 text-gray-500 hover:bg-gray-50" title="Nahoru">↑</button>
                    <button onClick={() => moveStep(s.id, 1)} className="rounded border border-gray-200 px-1.5 py-0.5 text-gray-500 hover:bg-gray-50" title="Dolů">↓</button>
                    <button onClick={() => editStep(s)} className="font-semibold text-brand-blue hover:underline">Upravit</button>
                    <button onClick={() => deleteStep(s.id)} className="font-semibold text-red-500 hover:text-red-700">Smazat</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Formulář kroku */}
          <div className="rounded-xl border border-gray-100 p-4">
            <p className="mb-3 text-sm font-semibold text-brand-dark">{obEditId ? "Upravit krok" : "Přidat krok"}</p>
            <div className="grid grid-cols-1 gap-3">
              <AdminInput label="Nadpis kroku *" value={obTitle} onChange={setObTitle} placeholder="Tady najdeš svoje videa" />
              <div>
                <label className="block text-xs font-semibold text-brand-dark mb-1">Popis</label>
                <textarea value={obBody} onChange={(e) => setObBody(e.target.value)} rows={2} placeholder="Krátce vysvětli, k čemu to je a kde to najde." className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue" />
              </div>
              <AdminInput label={'Tlačítko „Ukázat" vede na (nepovinné)'} value={obHref} onChange={setObHref} placeholder="např. /videoknihovna nebo /ucet (prázdné = bez tlačítka)" />
              <div>
                <label className="block text-xs font-semibold text-brand-dark mb-1">Obrázek (screenshot stránky)</label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-brand-blue hover:bg-brand-light">
                  {obUploading ? "Nahrávám…" : obImage ? "Změnit obrázek" : "Nahrát obrázek"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadObImage(f); e.target.value = ""; }} />
                </label>
              </div>

              {obImage && (
                <div>
                  <p className="mb-1 text-xs text-gray-500">Klikni do obrázku, kam dát kroužek. Velikost nastav posuvníkem.</p>
                  <div
                    className="relative inline-block max-w-full cursor-crosshair overflow-hidden rounded-lg ring-1 ring-gray-200"
                    onClick={(e) => {
                      const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      setObCx(Math.round(((e.clientX - r.left) / r.width) * 100));
                      setObCy(Math.round(((e.clientY - r.top) / r.height) * 100));
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={obImage} alt="" className="block max-h-72 w-auto" />
                    <span
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-brand-blue shadow-[0_0_0_3px_rgba(255,255,255,0.6)]"
                      style={{ left: `${obCx}%`, top: `${obCy}%`, width: `${obRadius * 2}%`, paddingBottom: `${obRadius * 2}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
                    <span>Velikost kroužku</span>
                    <input type="range" min={4} max={30} value={obRadius} onChange={(e) => setObRadius(Number(e.target.value))} className="flex-1" />
                    <span className="w-8 text-right">{obRadius}%</span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
                <button type="button" onClick={saveStep} className="btn-primary text-sm">{obEditId ? "Uložit změny" : "Přidat krok"}</button>
                {obEditId && <button type="button" onClick={resetOb} className="text-sm font-semibold text-gray-500 hover:text-brand-dark">Zrušit úpravu</button>}
              </div>
            </div>
          </div>
        </section>
        )}

        {tab === "blog" && <BlogAdmin />}

        {tab === "analytika" && (
        <section className="card p-6 mt-8">
          <h2 className="mb-1 inline-flex items-center gap-2 text-lg font-semibold text-brand-dark">
            <BarChart3 className="h-5 w-5 text-indigo-500" /> Web
          </h2>
          <p className="mb-5 text-sm text-gray-500">Návštěvnost a dění na webu (převážně za posledních 30 dní) + ruční deník (členství, výdaje). Skutečný zisk najdeš v záložce <strong>Celkem</strong>, rozbor příjmů z lekcí v <strong>Lekce → Rozbor</strong>.</p>

          {!analytics ? (
            <p className="text-sm text-gray-400">Načítám… Pokud se nic neobjeví, spusť v Supabase <strong>analytics.sql</strong>.</p>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Členů celkem" value={analytics.members.total} />
                <Metric label="Registrace 30 dní" value={analytics.reg30} sub={`${analytics.reg7} za 7 dní`} />
                <Metric label="Rezervace 30 dní" value={analytics.bookings.last30} sub={`${analytics.bookings.total} celkem`} />
                <Metric label="Návštěvy dnes" value={analytics.pv.today} sub={`${analytics.pv.total30} za 30 dní`} />
                <Metric label="Odcvičené minuty 30 dní" value={analytics.minutes30} />
                <Metric label="Aktivní cvičící 7 dní" value={analytics.active7} />
                <Metric label="Odběratelé newsletteru" value={analytics.subscribers} />
                <Metric label="Splněné výzvy" value={analytics.challenges_done} />
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-400">Členové podle úrovně</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <TierCard label="FREE" value={analytics.members.free} cls="bg-gray-100 text-gray-600" />
                  <TierCard label="MEMBER" value={analytics.members.member} cls="bg-blue-100 text-blue-700" />
                  <TierCard label="VIP" value={analytics.members.vip} cls="bg-violet-100 text-violet-700" />
                  <TierCard label="VIP+" value={analytics.members.vip_plus} cls="bg-amber-100 text-amber-700" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <BarChart title="Návštěvy / den" data={daily30(analytics.pv.daily)} color="bg-indigo-500" />
                <BarChart title="Registrace / den" data={daily30(analytics.reg_daily)} color="bg-emerald-500" />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <TopList title="Nejnavštěvovanější stránky" items={analytics.pv.top.map((x) => ({ label: x.path, value: x.n, unit: "návštěv" }))} />
                <TopList title="Nejsledovanější videa" items={analytics.top_videos.map((x) => ({ label: x.slug, value: x.minutes, unit: "min" }))} />
              </div>
            </div>
          )}

          {/* ── Finance z webu – roční přehled (členství + produkty) ── */}
          {(() => {
            const yr = String(new Date().getFullYear());
            const LESSON_CATS = new Set(["MS GEM", "Fitness lekce", "Fitness individuály"]);
            const webInc = finEntries.filter((e) => e.kind === "income" && String(e.at).slice(0, 4) === yr && !LESSON_CATS.has(e.category));
            const webColor = (c: string) => c.includes("VIP+") || c === "VIP+" ? "#d97706" : c === "VIP" ? "#7c3aed" : c === "MEMBER" ? "#2563eb" : c === "Kurz" ? "#0d9488" : "#64748b";
            const byCat = new Map<string, number>();
            for (const e of webInc) byCat.set(e.category, (byCat.get(e.category) ?? 0) + Number(e.amount_kc));
            const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
            const total = cats.reduce((s, [, v]) => s + v, 0);
            const MSHORT = ["Led", "Úno", "Bře", "Dub", "Kvě", "Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis", "Pro"];
            const months = Array.from({ length: 12 }, (_, i) => webInc.filter((e) => Number(String(e.at).slice(5, 7)) === i + 1).reduce((s, e) => s + Number(e.amount_kc), 0));
            const maxM = Math.max(1, ...months);
            const maxCat = Math.max(1, ...cats.map(([, v]) => v));
            return (
              <div className="mt-8 border-t border-gray-100 pt-6">
                <h3 className="mb-1 inline-flex items-center gap-2 text-lg font-semibold text-brand-dark">💳 Finance z webu · {yr} <span className="text-sm font-normal text-gray-400">· celkem {total.toLocaleString("cs-CZ")} Kč</span></h3>
                <p className="mb-4 text-sm text-gray-500">Příjmy z <strong>členství a online produktů</strong> (lekce jsou zvlášť v Lekce → Přehled a v Celkem).</p>
                {total === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-center text-sm text-gray-400">Zatím žádné příjmy z webu. Jakmile začneš prodávat členství nebo produkty (zapisuješ níže v „Ruční zadávání", nebo přijdou ze Stripe), uvidíš tady rozpad po zdrojích a měsících — stejně jako u Lekcí.</p>
                ) : (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-gray-100 p-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">Odkud máš nejvíc (členství / produkty)</p>
                      <div className="space-y-1.5">
                        {cats.map(([c, v]) => (
                          <div key={c} className="flex items-center gap-2.5 text-sm">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: webColor(c) }} />
                            <span className="w-24 shrink-0 truncate text-gray-600">{c}</span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${Math.round(v / maxCat * 100)}%`, background: webColor(c) }} /></div>
                            <span className="w-20 shrink-0 text-right font-semibold text-brand-dark">{v.toLocaleString("cs-CZ")} Kč</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-gray-100 p-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">Po měsících</p>
                      <div className="flex h-40 items-end gap-1.5">
                        {months.map((m, i) => (
                          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                            <span className="text-[9px] font-semibold text-gray-400">{m > 0 ? `${Math.round(m / 1000)}k` : ""}</span>
                            <div className="w-full rounded-sm bg-emerald-500" style={{ height: `${(m / maxM) * 100}%`, minHeight: m > 0 ? "4px" : "0" }} />
                            <span className="text-[10px] text-gray-500">{MSHORT[i]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── Finance ── */}
          <div className="mt-8 border-t border-gray-100 pt-6">
            <h3 className="mb-1 inline-flex items-center gap-2 text-lg font-semibold text-brand-dark">✏️ Ruční zadávání</h3>
            <p className="mb-4 text-sm text-gray-500">Místo pro ruční zápis toho, co se nepočítá z kalendáře — <strong>MS GEM</strong>, členství, produkty a <strong>výdaje</strong>. Přehledy a skutečný zisk najdeš v <strong>Lekce → Přehled</strong> a <strong>Celkem</strong>. <span className="text-gray-400">(Toto zadávání časem přesunu k Lekcím a Celkem; zatím zůstává tady.)</span></p>

            <div className="rounded-xl border border-gray-100 p-4">
              <p className="mb-3 text-sm font-semibold text-brand-dark">Přidat záznam</p>
              <div className="flex flex-wrap items-end gap-2">
                <select value={finKind} onChange={(e) => { const k = e.target.value as "income" | "expense"; setFinKind(k); setFinCat(k === "income" ? "MEMBER" : "Cloudflare"); }} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
                  <option value="income">Příjem</option>
                  <option value="expense">Výdaj</option>
                </select>
                <select value={finCat} onChange={(e) => setFinCat(e.target.value)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
                  {(finKind === "income" ? finIncomeCats : finExpenseCats).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={finAmount} onChange={(e) => setFinAmount(e.target.value)} placeholder="Částka (Kč)" inputMode="decimal" className="w-28 rounded-lg border border-gray-200 px-3 py-2 text-sm" />
                <DatePicker value={finDate} onChange={setFinDate} />
                <input value={finNote} onChange={(e) => setFinNote(e.target.value)} placeholder="Poznámka (nepovinné)" className="min-w-[120px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" />
                <button onClick={addFinance} className="btn-primary text-sm">Přidat</button>
              </div>
            </div>

            {finEntries.length > 0 && (
              <div className="mt-4">
                <button type="button" onClick={() => setShowFinList((v) => !v)} className="flex w-full items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs font-semibold text-brand-dark hover:bg-gray-100">
                  <span>Zapsané záznamy ({finEntries.length})</span>
                  <span className="text-gray-400">{showFinList ? "▲ skrýt" : "▼ zobrazit"}</span>
                </button>
                {showFinList && (
                  <div className="mt-2 max-h-72 space-y-1 overflow-y-auto pr-1">
                    {finEntries.map((e) => (
                      <div key={e.id} className="flex items-center gap-3 rounded-lg border border-gray-100 px-3 py-1.5 text-xs">
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-bold ${e.kind === "income" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{e.kind === "income" ? "+" : "−"}</span>
                        <span className="shrink-0 font-semibold text-brand-dark">{Math.round(Number(e.amount_kc)).toLocaleString("cs-CZ")} Kč</span>
                        <span className="text-gray-500">{e.category}</span>
                        {e.note && <span className="min-w-0 truncate text-gray-400">· {e.note}</span>}
                        <span className="ml-auto shrink-0 text-gray-400">{new Date(e.at).toLocaleDateString("cs-CZ")}</span>
                        <button onClick={() => delFinance(e.id)} className="shrink-0 text-gray-300 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
        )}
      </div>
    </div>
  );
}

function CheckGroup({
  label, options, selected, onToggle,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="sm:col-span-2">
      <label className="block text-xs font-semibold text-brand-dark mb-1">{label}</label>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = selected.includes(o);
          return (
            <button
              key={o}
              type="button"
              onClick={() => onToggle(o)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                on ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600 hover:bg-brand-light hover:text-brand-blue"
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AdminInput({
  label, value, onChange, type = "text", placeholder, required,
}: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string; required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-brand-dark mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue text-sm"
      />
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-brand-light flex items-center justify-center px-4">
      <div className="card p-8 text-center max-w-sm">{children}</div>
    </div>
  );
}

function AddDays({ onAdd }: { onAdd: (tierDb: string, days: number, logIncome: boolean) => void }) {
  const [t, setT] = useState("member");
  const [d, setD] = useState(30);
  const [paid, setPaid] = useState(true);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
      <span>Přidat:</span>
      <select value={t} onChange={(e) => setT(e.target.value)} className="rounded-md border border-gray-200 bg-white px-1.5 py-1 text-[11px] focus:outline-none">
        <option value="member">MEMBER</option>
        <option value="vip">VIP</option>
        <option value="vip_plus">VIP+</option>
      </select>
      <input type="number" min={1} value={d} onChange={(e) => setD(Math.max(1, Number(e.target.value) || 1))} className="w-14 rounded-md border border-gray-200 px-1.5 py-1 text-[11px] focus:outline-none" />
      <span>dní</span>
      <label className="inline-flex items-center gap-1" title="Započítat do tržeb (odškrtni u dárku zdarma)">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-3 w-3 rounded border-gray-300 text-brand-blue" />
        tržba
      </label>
      <button onClick={() => onAdd(t, d, paid)} className="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-brand-blue hover:bg-brand-light">Přidat</button>
    </div>
  );
}

function Pie({ slices }: { slices: { label: string; value: number; color: string }[] }) {
  const data = slices.filter((s) => s.value > 0);
  const total = data.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return <p className="text-xs text-gray-400">Zatím žádná data.</p>;
  const R = 55, sw = 26, circ = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0">
        <g transform="rotate(-90 70 70)">
          {data.map((s, i) => {
            const frac = s.value / total;
            const seg = (
              <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth={sw}
                strokeDasharray={`${frac * circ} ${circ - frac * circ}`} strokeDashoffset={-acc * circ} />
            );
            acc += frac;
            return seg;
          })}
        </g>
      </svg>
      <div className="min-w-[150px] flex-1 space-y-1">
        {data.map((s, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 truncate text-brand-dark">{s.label}</span>
            <span className="ml-auto whitespace-nowrap text-gray-500">{Math.round(s.value).toLocaleString("cs-CZ")} Kč · {Math.round((s.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <p className="text-2xl font-bold text-brand-dark">{value.toLocaleString("cs-CZ")}</p>
      <p className="text-[11px] leading-tight text-gray-500">{label}</p>
      {sub && <p className="text-[11px] text-gray-400">{sub}</p>}
    </div>
  );
}
function TierCard({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="rounded-xl border border-gray-100 p-3 text-center">
      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>
      <p className="mt-1 text-xl font-bold text-brand-dark">{value}</p>
    </div>
  );
}
function BarChart({ title, data, color }: { title: string; data: { label: string; n: number }[]; color: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <div className="rounded-xl border border-gray-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">{title}</p>
      <div className="flex h-24 items-end gap-[2px]">
        {data.map((d, i) => (
          <div key={i} className="flex-1" title={`${d.label}.: ${d.n}`}>
            <div className={`${color} rounded-sm`} style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n > 0 ? "2px" : "0" }} />
          </div>
        ))}
      </div>
      <p className="mt-1 text-[10px] text-gray-400">posledních 30 dní</p>
    </div>
  );
}
function TopList({ title, items }: { title: string; items: { label: string; value: number; unit: string }[] }) {
  const max = Math.max(1, ...items.map((x) => x.value));
  return (
    <div className="rounded-xl border border-gray-100 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-gray-400">Zatím žádná data.</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((x, i) => (
            <div key={i}>
              <div className="flex items-center justify-between text-xs">
                <span className="min-w-0 truncate text-brand-dark">{x.label}</span>
                <span className="ml-2 shrink-0 font-semibold text-gray-500">{x.value} {x.unit}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-indigo-400" style={{ width: `${(x.value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
