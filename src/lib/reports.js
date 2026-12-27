import { sourceLink } from "./network.mjs";
export const photoRefs = { select: { photo: { select: { id: true } } } };
export const details = {
  images: photoRefs,
  source: true,
  observations: {
    orderBy: { observed: "desc" },
    take: 10,
    select: { type: true, observed: true },
  },
  events: {
    orderBy: { at: "desc" },
    take: 10,
    select: { at: true, action: true, evidence: true },
  },
};
export function canManageReport(user, r) {
  return !!(
    user &&
    !r.sourceKey &&
    (user.role === "admin" || user.id === r.userId)
  );
}
export function serializeReport(r, user = null) {
  const {
    id,
    issueType,
    description,
    latitude,
    longitude,
    severity,
    address,
    status,
    createdAt,
    updatedAt,
    city,
    state,
    requestStatus,
    sourceKey,
    externalId,
    parentId,
    sourceUpdated,
    sourceClosed,
    resolution,
    confirmedAt,
    observations,
    events,
    hidden,
  } = r;
  const s = r.source;
  const imageUrls = (r.images || []).flatMap(({ photo }) =>
    photo ? ["/api/photos/" + photo.id] : [],
  );
  return {
    pendingRestoration: (r.images?.length || 0) - imageUrls.length,
    id,
    issueType,
    description,
    latitude,
    longitude,
    severity,
    address,
    status,
    createdAt,
    updatedAt,
    city,
    state,
    requestStatus,
    sourceKey,
    externalId,
    parentId,
    sourceUpdated,
    sourceClosed,
    resolution,
    confirmedAt,
    observations,
    events:
      user?.role === "admin"
        ? events
        : events?.filter(
            ({ action }) => action !== "Hidden" && action !== "Restored",
          ),
    hidden: user?.role === "admin" ? hidden : undefined,
    imageUrls,
    canEdit: canManageReport(user, r),
    admin: user?.role === "admin",
    publisher: s?.name || "Community",
    source: s
      ? {
          kind: s.kind,
          category: r.originalCategory,
          dataset: sourceLink(r.dataset) || sourceLink(s.dataset),
          published: s.published,
          success: s.success,
          health: s.health,
          stale:
            !s.enabled ||
            Date.now() - Math.min(+s.success, +s.published) >
              s.tolerance * 3600000 ||
            s.health === "stale",
        }
      : null,
  };
}
