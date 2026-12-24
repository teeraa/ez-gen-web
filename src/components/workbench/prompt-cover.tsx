import {
  Aperture, Building2, Camera, Clapperboard, Film, Focus, Gem, Image as ImageIcon, MoonStar, Mountain, Package, Paintbrush, PersonStanding, Rotate3d, Shirt, Sun, TreePine, UserRound, UtensilsCrossed, Video, Waves,
  type LucideIcon,
} from "lucide-react";
import type { PromptCategory, PromptItem } from "@/lib/library-api";
import w from "./workbench.module.css";

const BASE: Record<PromptCategory, { icon: LucideIcon; hue: number }> = {
  video: { icon: Video, hue: 212 },
  image: { icon: ImageIcon, hue: 168 },
  product: { icon: Package, hue: 30 },
  character: { icon: UserRound, hue: 338 },
  camera: { icon: Camera, hue: 262 },
};

// The first word found in the title picks the picture; the more specific words come first.
const SUBJECTS: [RegExp, LucideIcon][] = [
  [/360|หมุน/, Rotate3d],
  [/หินอ่อน|เครื่องประดับ|หรู|น้ำหอม/, Gem],
  [/อาหาร|เมนู|กาแฟ|ขนม/, UtensilsCrossed],
  [/เสื้อ|แฟชั่น|ชุด/, Shirt],
  [/ภูเขา|โดรน|วิว/, Mountain],
  [/ทะเล|น้ำตก|ชายหาด/, Waves],
  [/ป่า|สวน|ต้นไม้/, TreePine],
  [/กลางคืน|ค่ำคืน|นีออน/, MoonStar],
  [/เมือง|ตึก|ถนน/, Building2],
  [/สีน้ำ|วาด|ภาพประกอบ/, Paintbrush],
  [/ซูม|โคลสอัพ|ใบหน้า|หน้าตัวละคร/, Focus],
  [/เต็มตัว|ท่าทาง|ยืน/, PersonStanding],
  [/แสง|พระอาทิตย์|เช้า/, Sun],
  [/ซีเนมาติก|ภาพยนตร์|หนัง/, Clapperboard],
  [/เปิดเรื่อง|ฉาก/, Film],
  [/เลนส์|โบเก้|โฟกัส/, Aperture],
];

/** A cover that tells prompts apart: the colour is the category, the picture what the prompt is about. */
export function PromptCover({ prompt }: { prompt: Pick<PromptItem, "id" | "title" | "category"> }) {
  const base = BASE[prompt.category];
  const Icon = SUBJECTS.find(([words]) => words.test(prompt.title))?.[1] ?? base.icon;
  // A small shift per prompt keeps neighbours of one category from looking the same.
  const shift = ([...prompt.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7) % 5) * 7 - 14;
  const hue = base.hue + shift;
  return (
    <span className={w.promptCover} aria-hidden style={{ background: `linear-gradient(135deg, hsl(${hue} 62% 52%), hsl(${hue + 16} 60% 34%))` }}>
      <Icon className={w.promptGhost} strokeWidth={1} />
      <Icon strokeWidth={1.6} />
    </span>
  );
}
