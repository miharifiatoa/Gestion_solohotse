import { describe, expect, it } from "vitest"
import type { User } from "../context/AppContext"
import { canUpload, profilOf } from "./profil"

const user = (role: string, permissions: string[] = []): User => ({
  name: "Utilisateur Test",
  email: "test@example.mg",
  role,
  avatar: "",
  permissions,
})

describe("profil — profilOf", () => {
  it("classe les rôles connus", () => {
    expect(profilOf(null)).toBe("inconnu")
    expect(profilOf(undefined)).toBe("inconnu")
    expect(profilOf(user("admin"))).toBe("admin")
    expect(profilOf(user("Super Admin"))).toBe("admin")
    expect(profilOf(user("client"))).toBe("client")
    expect(profilOf(user("photographer"))).toBe("photographe")
    expect(profilOf(user("chef_mission"))).toBe("terrain")
    expect(profilOf(user("agent_terrain"))).toBe("terrain")
  })

  it("laisse les rôles non classés en inconnu", () => {
    expect(profilOf(user("actor"))).toBe("inconnu")
    expect(profilOf(user("visiteur"))).toBe("inconnu")
    expect(profilOf(user(""))).toBe("inconnu")
  })
})

describe("profil — canUpload", () => {
  it("autorise ALL et MEDIA_WRITE uniquement", () => {
    expect(canUpload(user("admin", ["ALL"]))).toBe(true)
    expect(canUpload(user("photographer", ["MEDIA_WRITE"]))).toBe(true)
    expect(canUpload(user("client", ["MEDIA_READ"]))).toBe(false)
    expect(canUpload(user("client"))).toBe(false)
    expect(canUpload(null)).toBe(false)
    expect(canUpload(undefined)).toBe(false)
  })
})
