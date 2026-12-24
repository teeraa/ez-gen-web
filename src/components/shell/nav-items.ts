import {
  AudioLines,
  Clapperboard,
  Film,
  ImagePlus,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  Palette,
  Plug,
  Scissors,
  ScrollText,
  Settings,
  Sparkles,
  Store,
  Wand2,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match the path exactly instead of as a prefix (for "/studio"). */
  exact?: boolean;
  /** Shown in the menu but not clickable yet (feature in development). */
  disabled?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const DASHBOARD_HREF = "/studio/dashboard";

// One menu for every signed-in page: make something, then the pieces and finished work to reuse.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "สร้าง",
    items: [
      { href: DASHBOARD_HREF, label: "แดชบอร์ด", icon: LayoutDashboard },
      { href: "/studio/images", label: "สร้างภาพ", icon: ImagePlus },
      { href: "/studio", label: "สร้างวิดีโอ", icon: Sparkles, exact: true },
      { href: "/studio/film", label: "ภาพยนตร์", icon: Film },
      { href: "/studio/marketplace", label: "Marketplace", icon: Store },
    ],
  },
  {
    label: "องค์ประกอบ",
    items: [
      { href: "/studio/library", label: "คลังผลงาน", icon: Images },
      { href: "/studio/skills", label: "สกิล", icon: Wand2 },
      { href: "/studio/prompts", label: "Prompt", icon: ScrollText },
      { href: "/studio/voice", label: "เสียง", icon: AudioLines },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = { href: "/studio/settings", label: "ตั้งค่า", icon: Settings };

/** Shown only to admins (users.role = "admin"); the API checks the role on every call too. */
export const ADMIN_GROUP: NavGroup = {
  label: "ผู้ดูแลระบบ",
  items: [{ href: "/studio/admin/content", label: "จัดการเนื้อหา", icon: LayoutTemplate }],
};

// Pages that still exist but are no longer in the menu keep their title in the navbar.
const UNLISTED_ITEMS: NavItem[] = [
  { href: "/studio/director", label: "ผู้กำกับ", icon: Clapperboard },
  { href: "/studio/ai-editor", label: "AI ตัดต่อ", icon: Scissors },
  { href: "/studio/styles", label: "สไตล์ภาพ", icon: Palette },
  { href: "/studio/jobs", label: "งานที่สร้าง", icon: ListChecks },
  { href: "/studio/mcp", label: "MCP", icon: Plug },
  { href: "/studio/projects", label: "โปรเจกต์", icon: Clapperboard },
  { href: "/studio/story-flow", label: "เรื่องยาว", icon: Clapperboard },
  { href: "/studio/characters", label: "ตัวละคร", icon: Sparkles },
  { href: "/studio/scenes", label: "ฉาก", icon: Film },
];

const ALL_ITEMS = [...NAV_GROUPS.flatMap((group) => group.items), ...ADMIN_GROUP.items, SETTINGS_ITEM, ...UNLISTED_ITEMS];

export function isActive(path: string, item: NavItem) {
  return item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`);
}

/** The menu entry the current path belongs to, for the navbar breadcrumb. */
export function currentSection(path: string): { label: string; href: string } {
  // Longest match wins, so /studio/characters beats /studio.
  const match = ALL_ITEMS.filter((item) => isActive(path, item) || (!item.exact && path.startsWith(item.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (match) return { label: match.label, href: match.href };
  return path.startsWith("/studio") ? { label: "สร้างวิดีโอ", href: "/studio" } : { label: "หน้าแรก", href: "/" };
}

/** Second breadcrumb segment for detail pages such as /studio/characters/new or /:id. */
export function currentPage(path: string) {
  const parts = path.split("/").filter(Boolean);
  // A menu page that sits deeper than /studio/<menu> (such as /studio/admin/content) is not a detail page.
  if (parts.length < 3 || ALL_ITEMS.some((item) => item.href === path)) return undefined;
  return parts[2] === "new" ? "สร้างใหม่" : "รายละเอียด";
}
