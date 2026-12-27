export const categories = {
  pothole: "Pothole",
  cracked_pavement: "Cracked pavement",
  uneven_surface: "Uneven surface",
  failed_repair: "Failed repair",
  other_road_damage: "Other road damage",
};
export const label = (type) =>
  categories[type] ??
  {
    damaged_road: "Road damage",
    debris: "Debris",
    signage: "Signage",
    other: "Other",
  }[type] + " (archive)";
export const states = {
  reported: ["Reported", "!", "active"],
  in_progress: ["In progress", "…", "progress"],
  fixed: ["Repaired", "✓", "fixed"],
  possible: ["Possible pothole", "?", "unknown"],
  closed: ["Closed · repair unconfirmed", "–", "unknown"],
  duplicate: ["Duplicate", "=", "unknown"],
  referred: ["Referred", "↗", "unknown"],
  cancelled: ["Cancelled", "×", "unknown"],
  unknown: ["Unknown", "?", "unknown"],
  stale: ["Needs confirmation", "?", "unknown"],
};
export const day = 86400000;
export function ageState(report, now = Date.now()) {
  const days = (now - new Date(report.confirmedAt || report.createdAt)) / day;
  const active = ["reported", "in_progress", "possible"].includes(
    report.status,
  );
  return {
    days,
    older: active && days > 30,
    state:
      active && (days > 60 || (report.status === "possible" && days > 7))
        ? "stale"
        : report.status,
  };
}
export function safeReturn(path) {
  if (
    typeof path !== "string" ||
    path.length > 1500 ||
    !/^\/(?:map|report|profile|me\/reports|issue\/\d+)?(?:\?[^#]*)?$/.test(path)
  )
    return "/";
  try {
    let decoded = path;
    for (let i = 0; i < 5; i++) {
      if (/[\\\p{Cc}]/u.test(decoded) || decoded.includes("//")) return "/";
      if (!decoded.includes("%")) return path;
      decoded = decodeURIComponent(decoded);
    }
  } catch {}
  return "/";
}
