import { describe, expect, it } from "vitest";
import { filterSerializedJobs, type SerializedJob } from "@/lib/job-filters";
import { normalizeCityOption } from "@/lib/ui-helpers";
import {
  filterVietnamCities,
  getCityDisplayLabel,
  isValidJobCity,
  normalizeVietnamCity,
  VIETNAM_CITIES,
} from "@/lib/vietnam-cities";

describe("vietnam-cities (63 provinces/cities single source of truth)", () => {
  it("contains exactly 63 unique provinces and cities with popular hubs pinned first", () => {
    expect(VIETNAM_CITIES).toHaveLength(63);
    const values = new Set(VIETNAM_CITIES.map((c) => c.value));
    const slugs = new Set(VIETNAM_CITIES.map((c) => c.slug));
    expect(values.size).toBe(63);
    expect(slugs.size).toBe(63);

    expect(VIETNAM_CITIES[0].value).toBe("Ho Chi Minh");
    expect(VIETNAM_CITIES[1].value).toBe("Ha Noi");
    expect(VIETNAM_CITIES[2].value).toBe("Da Nang");
  });

  it("normalizes Vietnamese diacritics, slugs, and common aliases accurately", () => {
    expect(normalizeVietnamCity("TP. Hồ Chí Minh")).toBe("Ho Chi Minh");
    expect(normalizeVietnamCity("hcm")).toBe("Ho Chi Minh");
    expect(normalizeVietnamCity("Hà Nội")).toBe("Ha Noi");
    expect(normalizeVietnamCity("Đà Nẵng")).toBe("Da Nang");
    expect(normalizeVietnamCity("Cần Thơ")).toBe("Can Tho");
    expect(normalizeVietnamCity("Thừa Thiên Huế")).toBe("Thua Thien Hue");
    expect(normalizeVietnamCity("Huế")).toBe("Thua Thien Hue");
    expect(normalizeVietnamCity("Nha Trang")).toBe("Khanh Hoa");
    expect(normalizeVietnamCity("Đà Lạt")).toBe("Lam Dong");
    expect(normalizeVietnamCity("Quy Nhơn")).toBe("Binh Dinh");
    expect(normalizeVietnamCity("Vũng Tàu")).toBe("Ba Ria - Vung Tau");
    expect(normalizeVietnamCity("Bình Dương")).toBe("Binh Duong");
    expect(normalizeVietnamCity("Unknown Planet")).toBeNull();
  });

  it("validates 63 cities plus legacy Remote and formats bilingual display labels", () => {
    expect(isValidJobCity("Can Tho")).toBe(true);
    expect(isValidJobCity("Binh Duong")).toBe(true);
    expect(isValidJobCity("Remote")).toBe(true);
    expect(isValidJobCity("Tokyo")).toBe(false);

    expect(getCityDisplayLabel("Ho Chi Minh", "vi")).toBe("TP. Hồ Chí Minh");
    expect(getCityDisplayLabel("Ho Chi Minh", "en")).toBe("Ho Chi Minh");
    expect(getCityDisplayLabel("Can Tho", "vi")).toBe("Cần Thơ");
    expect(normalizeCityOption("can-tho")).toBe("Can Tho");
  });

  it("filters 63 cities accent-insensitively", () => {
    const res1 = filterVietnamCities("can tho");
    expect(res1.some((c) => c.value === "Can Tho")).toBe(true);
    const res2 = filterVietnamCities("Đắk Lắk");
    expect(res2.some((c) => c.value === "Dak Lak")).toBe(true);
  });

  it("filterSerializedJobs matches city=remote against BOTH citySlug==='remote' AND workMode==='Remote'", () => {
    const makeJob = (
      id: string,
      city: string,
      citySlug: string,
      workMode: string,
    ): SerializedJob =>
      ({
        id,
        slug: id,
        title: `Job ${id}`,
        companyId: "c1",
        city,
        citySlug,
        workMode,
        salaryMin: 1000,
        salaryMax: 2000,
        currency: "USD",
        level: "Junior",
        skills: ["TypeScript"],
        skillSlugs: ["typescript"],
        summary: "Summary",
        description: "Description",
        requirements: [],
        benefits: [],
        isHot: false,
        isActive: true,
        moderationStatus: "approved",
        moderationReason: null,
        flaggedKeywords: "[]",
        createdAt: new Date(),
        company: {
          id: "c1",
          slug: "co",
          name: "Co",
          logoText: "CO",
          logoColor: "#000",
          city: "Ho Chi Minh",
          country: "Vietnam",
          industry: "Tech",
          companySize: "50",
          workingDays: "Mon-Fri",
          overtimePolicy: "No OT",
          description: "Desc",
          skills: [],
          isTopEmployer: false,
          rating: 4.5,
          taxCode: null,
          address: null,
          website: null,
          representativeName: null,
          ownerId: null,
          verificationStatus: "verified",
          rejectionReason: null,
          createdAt: new Date(),
        },
      }) as SerializedJob;

    const jobs = [
      makeJob("j1", "Ho Chi Minh", "ho-chi-minh", "Remote"),
      makeJob("j2", "Remote", "remote", "Remote"),
      makeJob("j3", "Ho Chi Minh", "ho-chi-minh", "Hybrid"),
      makeJob("j4", "Can Tho", "can-tho", "At Office"),
    ];

    const remoteFiltered = filterSerializedJobs(jobs, { city: "remote" });
    expect(remoteFiltered.map((j) => j.id)).toEqual(["j1", "j2"]);

    const canThoFiltered = filterSerializedJobs(jobs, { city: "can-tho" });
    expect(canThoFiltered.map((j) => j.id)).toEqual(["j4"]);
  });
});
