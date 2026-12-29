export const isAdminRole = (role?: string) => /admin|super/i.test(role ?? "")

export const isPhotographerRole = (
  role?: string,
  can?: (p: string) => boolean,
) =>
  !isAdminRole(role) &&
  (/photograph/i.test(role ?? "") || !!can?.("MEDIA_WRITE"))
