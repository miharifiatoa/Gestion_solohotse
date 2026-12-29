import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { notificationService } from "../services/notificationService"

export function NotificationBadge({ onClick }: { onClick: () => void }) {
  const { user, unreadCount } = useApp()
  if (!user || unreadCount === 0) return null

  return (
    <button
      onClick={onClick}
      className="relative p-2 rounded hover:brightness-125"
      aria-label={`${unreadCount} notifications`}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      <span
        className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] flex items-center justify-center font-bold"
        style={{ background: "#f87171", color: "#0c0c0e" }}
      >
        {unreadCount > 99 ? "99+" : unreadCount}
      </span>
    </button>
  )
}
