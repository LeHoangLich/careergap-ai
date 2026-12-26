import type { Locale } from "@/lib/i18n";

export interface VietnamCityItem {
  value: string; // Canonical ASCII stored in DB (e.g. "Ho Chi Minh", "Ha Noi", "Can Tho")
  slug: string; // URL slug (e.g. "ho-chi-minh")
  labelEn: string;
  labelVi: string;
  popular?: boolean;
  aliases?: readonly string[];
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

/**
 * Single source of truth for all 63 provinces and centrally-governed cities of Vietnam.
 * Top IT recruitment hubs are pinned first (popular: true), followed by the remaining
 * provinces in alphabetical order.
 */
export const VIETNAM_CITIES: readonly VietnamCityItem[] = [
  // Pinned Popular IT Hubs (7)
  {
    value: "Ho Chi Minh",
    slug: "ho-chi-minh",
    labelEn: "Ho Chi Minh",
    labelVi: "TP. Hồ Chí Minh",
    popular: true,
    aliases: ["hcm", "tphcm", "tp.hcm", "tp hcm", "sai gon", "saigon", "ho chi minh city", "hcmc"],
  },
  {
    value: "Ha Noi",
    slug: "ha-noi",
    labelEn: "Ha Noi",
    labelVi: "Hà Nội",
    popular: true,
    aliases: ["hn", "hanoi", "tp ha noi", "tp. ha noi"],
  },
  {
    value: "Da Nang",
    slug: "da-nang",
    labelEn: "Da Nang",
    labelVi: "Đà Nẵng",
    popular: true,
    aliases: ["dn", "danang", "tp da nang"],
  },
  {
    value: "Can Tho",
    slug: "can-tho",
    labelEn: "Can Tho",
    labelVi: "Cần Thơ",
    popular: true,
    aliases: ["cantho", "tp can tho"],
  },
  {
    value: "Hai Phong",
    slug: "hai-phong",
    labelEn: "Hai Phong",
    labelVi: "Hải Phòng",
    popular: true,
    aliases: ["haiphong", "tp hai phong"],
  },
  {
    value: "Binh Duong",
    slug: "binh-duong",
    labelEn: "Binh Duong",
    labelVi: "Bình Dương",
    popular: true,
    aliases: ["binhduong", "thu dau mot"],
  },
  {
    value: "Thua Thien Hue",
    slug: "thua-thien-hue",
    labelEn: "Thua Thien Hue",
    labelVi: "Thừa Thiên Huế",
    popular: true,
    aliases: ["hue", "tp hue"],
  },

  // Remaining 56 Provinces (Alphabetical)
  { value: "An Giang", slug: "an-giang", labelEn: "An Giang", labelVi: "An Giang" },
  {
    value: "Ba Ria - Vung Tau",
    slug: "ba-ria-vung-tau",
    labelEn: "Ba Ria - Vung Tau",
    labelVi: "Bà Rịa - Vũng Tàu",
    aliases: ["vung tau", "ba ria", "brvt", "br-vt"],
  },
  { value: "Bac Giang", slug: "bac-giang", labelEn: "Bac Giang", labelVi: "Bắc Giang" },
  { value: "Bac Kan", slug: "bac-kan", labelEn: "Bac Kan", labelVi: "Bắc Kạn" },
  { value: "Bac Lieu", slug: "bac-lieu", labelEn: "Bac Lieu", labelVi: "Bạc Liêu" },
  { value: "Bac Ninh", slug: "bac-ninh", labelEn: "Bac Ninh", labelVi: "Bắc Ninh" },
  { value: "Ben Tre", slug: "ben-tre", labelEn: "Ben Tre", labelVi: "Bến Tre" },
  {
    value: "Binh Dinh",
    slug: "binh-dinh",
    labelEn: "Binh Dinh",
    labelVi: "Bình Định",
    aliases: ["quy nhon", "qui nhon"],
  },
  { value: "Binh Phuoc", slug: "binh-phuoc", labelEn: "Binh Phuoc", labelVi: "Bình Phước" },
  { value: "Binh Thuan", slug: "binh-thuan", labelEn: "Binh Thuan", labelVi: "Bình Thuận", aliases: ["phan thiet"] },
  { value: "Ca Mau", slug: "ca-mau", labelEn: "Ca Mau", labelVi: "Cà Mau" },
  { value: "Cao Bang", slug: "cao-bang", labelEn: "Cao Bang", labelVi: "Cao Bằng" },
  { value: "Dak Lak", slug: "dak-lak", labelEn: "Dak Lak", labelVi: "Đắk Lắk", aliases: ["buon ma thuot"] },
  { value: "Dak Nong", slug: "dak-nong", labelEn: "Dak Nong", labelVi: "Đắk Nông" },
  { value: "Dien Bien", slug: "dien-bien", labelEn: "Dien Bien", labelVi: "Điện Biên" },
  { value: "Dong Nai", slug: "dong-nai", labelEn: "Dong Nai", labelVi: "Đồng Nai", aliases: ["bien hoa"] },
  { value: "Dong Thap", slug: "dong-thap", labelEn: "Dong Thap", labelVi: "Đồng Tháp" },
  { value: "Gia Lai", slug: "gia-lai", labelEn: "Gia Lai", labelVi: "Gia Lai", aliases: ["pleiku"] },
  { value: "Ha Giang", slug: "ha-giang", labelEn: "Ha Giang", labelVi: "Hà Giang" },
  { value: "Ha Nam", slug: "ha-nam", labelEn: "Ha Nam", labelVi: "Hà Nam" },
  { value: "Ha Tinh", slug: "ha-tinh", labelEn: "Ha Tinh", labelVi: "Hà Tĩnh" },
  { value: "Hai Duong", slug: "hai-duong", labelEn: "Hai Duong", labelVi: "Hải Dương" },
  { value: "Hau Giang", slug: "hau-giang", labelEn: "Hau Giang", labelVi: "Hậu Giang" },
  { value: "Hoa Binh", slug: "hoa-binh", labelEn: "Hoa Binh", labelVi: "Hòa Bình" },
  { value: "Hung Yen", slug: "hung-yen", labelEn: "Hung Yen", labelVi: "Hưng Yên" },
  { value: "Khanh Hoa", slug: "khanh-hoa", labelEn: "Khanh Hoa", labelVi: "Khánh Hòa", aliases: ["nha trang"] },
  { value: "Kien Giang", slug: "kien-giang", labelEn: "Kien Giang", labelVi: "Kiên Giang", aliases: ["phu quoc", "rach gia"] },
  { value: "Kon Tum", slug: "kon-tum", labelEn: "Kon Tum", labelVi: "Kon Tum" },
  { value: "Lai Chau", slug: "lai-chau", labelEn: "Lai Chau", labelVi: "Lai Châu" },
  { value: "Lam Dong", slug: "lam-dong", labelEn: "Lam Dong", labelVi: "Lâm Đồng", aliases: ["da lat", "dalat"] },
  { value: "Lang Son", slug: "lang-son", labelEn: "Lang Son", labelVi: "Lạng Sơn" },
  { value: "Lao Cai", slug: "lao-cai", labelEn: "Lao Cai", labelVi: "Lào Cai" },
  { value: "Long An", slug: "long-an", labelEn: "Long An", labelVi: "Long An" },
  { value: "Nam Dinh", slug: "nam-dinh", labelEn: "Nam Dinh", labelVi: "Nam Định" },
  { value: "Nghe An", slug: "nghe-an", labelEn: "Nghe An", labelVi: "Nghệ An", aliases: ["tp vinh", "vinh"] },
  { value: "Ninh Binh", slug: "ninh-binh", labelEn: "Ninh Binh", labelVi: "Ninh Bình" },
  { value: "Ninh Thuan", slug: "ninh-thuan", labelEn: "Ninh Thuan", labelVi: "Ninh Thuận" },
  { value: "Phu Tho", slug: "phu-tho", labelEn: "Phu Tho", labelVi: "Phú Thọ", aliases: ["viet tri"] },
  { value: "Phu Yen", slug: "phu-yen", labelEn: "Phu Yen", labelVi: "Phú Yên", aliases: ["tuy hoa"] },
  { value: "Quang Binh", slug: "quang-binh", labelEn: "Quang Binh", labelVi: "Quảng Bình", aliases: ["dong hoi"] },
  { value: "Quang Nam", slug: "quang-nam", labelEn: "Quang Nam", labelVi: "Quảng Nam", aliases: ["tam ky", "hoi an"] },
  { value: "Quang Ngai", slug: "quang-ngai", labelEn: "Quang Ngai", labelVi: "Quảng Ngãi" },
  { value: "Quang Ninh", slug: "quang-ninh", labelEn: "Quang Ninh", labelVi: "Quảng Ninh", aliases: ["ha long"] },
  { value: "Quang Tri", slug: "quang-tri", labelEn: "Quang Tri", labelVi: "Quảng Trị" },
  { value: "Soc Trang", slug: "soc-trang", labelEn: "Soc Trang", labelVi: "Sóc Trăng" },
  { value: "Son La", slug: "son-la", labelEn: "Son La", labelVi: "Sơn La" },
  { value: "Tay Ninh", slug: "tay-ninh", labelEn: "Tay Ninh", labelVi: "Tây Ninh" },
  { value: "Thai Binh", slug: "thai-binh", labelEn: "Thai Binh", labelVi: "Thái Bình" },
  { value: "Thai Nguyen", slug: "thai-nguyen", labelEn: "Thai Nguyen", labelVi: "Thái Nguyên" },
  { value: "Thanh Hoa", slug: "thanh-hoa", labelEn: "Thanh Hoa", labelVi: "Thanh Hóa" },
  { value: "Tien Giang", slug: "tien-giang", labelEn: "Tien Giang", labelVi: "Tiền Giang", aliases: ["my tho"] },
  { value: "Tra Vinh", slug: "tra-vinh", labelEn: "Tra Vinh", labelVi: "Trà Vinh" },
  { value: "Tuyen Quang", slug: "tuyen-quang", labelEn: "Tuyen Quang", labelVi: "Tuyên Quang" },
  { value: "Vinh Long", slug: "vinh-long", labelEn: "Vinh Long", labelVi: "Vĩnh Long" },
  { value: "Vinh Phuc", slug: "vinh-phuc", labelEn: "Vinh Phuc", labelVi: "Vĩnh Phúc" },
  { value: "Yen Bai", slug: "yen-bai", labelEn: "Yen Bai", labelVi: "Yên Bái" },
] as const;

export const VIETNAM_CITY_VALUES: readonly string[] = VIETNAM_CITIES.map(
  (c) => c.value,
);

/**
 * Includes "Remote" for backward compatibility with existing DB records and tests.
 */
export const VALID_JOB_CITY_VALUES: readonly string[] = [
  ...VIETNAM_CITY_VALUES,
  "Remote",
];

const CITY_BY_VALUE_LOWER = new Map<string, VietnamCityItem>();
const CITY_BY_SLUG = new Map<string, VietnamCityItem>();

for (const city of VIETNAM_CITIES) {
  CITY_BY_VALUE_LOWER.set(city.value.toLowerCase(), city);
  CITY_BY_SLUG.set(city.slug, city);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isValidJobCity(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "remote") return true;
  return CITY_BY_VALUE_LOWER.has(trimmed);
}

/**
 * Normalizes any city mention (Vietnamese with diacritics, ASCII, slug, or common alias
 * like "HCM", "HN", "Đà Nẵng", "Cần Thơ", "Nha Trang") into a canonical value.
 * Returns null if no recognized Vietnam city (or Remote when allowRemote=true) is found.
 */
export function normalizeVietnamCity(
  raw?: string | null,
  options: { allowRemote?: boolean } = {},
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const ascii = stripVietnameseDiacritics(trimmed).toLowerCase();
  const slugified = ascii
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (options.allowRemote && (slugified === "remote" || ascii.includes("remote") || ascii.includes("tu xa"))) {
    // Check if an explicit physical city is also present first; if so, prefer the physical city
    const physical = normalizeVietnamCity(raw, { allowRemote: false });
    if (physical) return physical;
    return "Remote";
  }

  // 1. Exact value or slug match
  const exactBySlug = CITY_BY_SLUG.get(slugified);
  if (exactBySlug) return exactBySlug.value;
  const exactByValue = CITY_BY_VALUE_LOWER.get(ascii);
  if (exactByValue) return exactByValue.value;

  // 2. Substring / word-boundary match against city names and aliases
  for (const city of VIETNAM_CITIES) {
    const candidates = [
      city.value.toLowerCase(),
      ...(city.aliases ?? []),
    ];
    for (const candidate of candidates) {
      if (candidate.length <= 3) {
        const re = new RegExp(`\\b${escapeRegExp(candidate)}\\b`, "i");
        if (re.test(ascii)) return city.value;
      } else if (ascii.includes(candidate)) {
        return city.value;
      }
    }
  }

  return null;
}

export function getCityDisplayLabel(
  rawValue: string | null | undefined,
  locale: Locale,
): string {
  if (!rawValue) return "";
  const lower = rawValue.trim().toLowerCase();
  if (lower === "all" || lower === "all cities" || lower === "all-cities") {
    return locale === "vi" ? "Tất cả thành phố" : "All Cities";
  }
  if (lower === "remote") {
    return locale === "vi" ? "Remote (Từ xa)" : "Remote";
  }
  const byValue = CITY_BY_VALUE_LOWER.get(lower);
  if (byValue) {
    return locale === "vi" ? byValue.labelVi : byValue.labelEn;
  }
  const bySlug = CITY_BY_SLUG.get(lower);
  if (bySlug) {
    return locale === "vi" ? bySlug.labelVi : bySlug.labelEn;
  }
  return rawValue;
}

export function filterVietnamCities(query: string): VietnamCityItem[] {
  const q = stripVietnameseDiacritics(query.trim()).toLowerCase();
  if (!q) return [...VIETNAM_CITIES];

  return VIETNAM_CITIES.filter((city) => {
    const haystacks = [
      city.value.toLowerCase(),
      stripVietnameseDiacritics(city.labelVi).toLowerCase(),
      ...(city.aliases ?? []),
    ];
    return haystacks.some((h) => h.includes(q));
  });
}
