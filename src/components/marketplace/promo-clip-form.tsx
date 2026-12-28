"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, Loader2, Mic, RefreshCw, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import { ImagePicker } from "./marketplace-ui";
import { CharacterVoicePicker } from "@/components/voice/character-voice-picker";
import { voiceInputOf, type CharacterVoiceInput } from "@/lib/voice-api";
import {
  MarketplaceApiError, failText, marketplaceApi,
  type Clip, type Content, type Product, type ProductImage, type PromoActor, type PromoCheck, type PromoOptions, type PromoRatio, type PromoSpeaker, type PromoStyle, type RuleHit,
} from "@/lib/marketplace-api";

const SCENE_MAX = 2000;
const VOICE_MAX = 300;
const ACTOR_MAX = 200;
const SECONDS = [10, 15, 20, 30];
/** Rough pace of a Thai voice-over (characters without spaces per second), for the coverage meter. */
// Uploaded and cloned voices often speak slower than the presets; the API measures the real take.
const THAI_CHARS_PER_SEC = 8;
const RATIO_LABEL: Record<PromoRatio, string> = { "9:16": "แนวตั้ง 9:16", "1:1": "จัตุรัส 1:1", "16:9": "แนวนอน 16:9" };
const ACTORS: { key: PromoActor; label: string }[] = [{ key: "human", label: "คน" }, { key: "animal", label: "สัตว์" }, { key: "", label: "ไม่มี (โชว์สินค้าอย่างเดียว)" }];
const ACTOR_HINT: Record<PromoActor, string> = { human: "เช่น ผู้หญิงวัยทำงาน 25-35 ปี · วัยรุ่นสายสตรีท · คุณแม่ลูกอ่อน", animal: "เช่น แมวส้มขนสั้น · สุนัขโกลเด้นรีทรีฟเวอร์", "": "" };
type Speaker = PromoSpeaker | "none";
const SPEAKER_LABEL: Record<Speaker, string> = { none: "ไม่มีเสียงพูด", narrator: "ผู้บรรยายนอกจอ", actor: "คนในคลิปพูดกับกล้อง" };
type Step = 1 | 2 | 3 | 4;

/** Characters that are actually spoken (spaces and punctuation do not take time). */
const spokenLength = (text: string) => text.replace(/[\s.,!?…"“”'‘’()\-]/g, "").length;

/**
 * Promo clip from product photos, one step at a time: photos → clip direction (style, who uses
 * the product, length) → script and voice (who speaks and in whose voice, checked against Thai
 * ad rules as you type) → review and create. With `from`, it makes another take of that clip: every
 * setting is copied from it and the form opens at the review step.
 */
export function PromoClipForm({ product, options, initialScene, from, onCreated, notify }: {
  product: Product; options: PromoOptions; initialScene?: string; from?: Clip;
  onCreated: (content: Content) => void; onClose: () => void; notify: (text: string) => void;
}) {
  const max = options.maxImages;
  // Photos of the earlier clip that are still on the product; clips made before ids were kept have
  // none, and use all the product's photos. Photos attached to that clip only are not carried over.
  const kept = from?.imageIds?.filter((imageId) => product.images.some((img) => img.id === imageId)) ?? [];
  const lostImages = from?.imageIds ? from.imageCount - kept.length : 0;
  const [step, setStep] = useState<Step>(from && product.images.length > 0 ? 4 : 1);
  // The page toast sits behind the drawer, so failures are also shown where the person is looking.
  const [failure, setFailure] = useState<{ text: string; step?: Step } | null>(null);
  const [picked, setPicked] = useState<string[]>(() => kept.length ? kept : product.images.slice(0, max).map((img) => img.id));
  const [extra, setExtra] = useState<ProductImage[]>([]);
  const [style, setStyle] = useState<PromoStyle>(from?.style ?? options.styles[0]?.key ?? "showcase");
  const [actor, setActor] = useState<PromoActor>(from ? from.actor : "human");
  const [actorDescription, setActorDescription] = useState(from?.actorDescription ?? "");
  const [seconds, setSeconds] = useState(from?.durationSeconds ?? 15);
  const [ratio, setRatio] = useState<PromoRatio>(from?.aspectRatio ?? "9:16");
  const [scene, setScene] = useState(from?.scene ?? initialScene ?? "");
  const [speaker, setSpeaker] = useState<Speaker>(!options.voiceAvailable || (from && !from.voiceover) ? "none" : from?.speaker || "narrator");
  const [voice, setVoice] = useState<CharacterVoiceInput>(() => voiceInputOf(from?.voice));
  const [voiceover, setVoiceover] = useState(from?.voiceover ?? "");
  const [draft, setDraft] = useState(true);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<PromoCheck | null>(null);
  const [checking, setChecking] = useState(false);
  // One key per submitted request: a retry after a lost response returns the same clip, not a second charge.
  const key = useRef(crypto.randomUUID());

  const total = picked.length + extra.length;
  const speaks = speaker !== "none";
  const hasVoice = !!(voice.voiceId || voice.templateId);
  const words = speaks ? voiceover.trim() : "";
  const styleInfo = options.styles.find((s) => s.key === style);

  // An animal (or nobody) on screen cannot speak; fall back to a narrator.
  useEffect(() => { if (speaker === "actor" && actor !== "human") setSpeaker("narrator"); }, [actor, speaker]);

  // Thai ad rules on what is spoken and shown, checked as the seller types (free, no AI).
  useEffect(() => {
    if (!scene.trim() && !words) { setCheck(null); return; }
    const ctl = new AbortController();
    setChecking(true);
    const timer = window.setTimeout(() => {
      marketplaceApi.promoCheck(product.id, {
        scene: scene.trim(), voiceover: words, ...(hasVoice && words ? { voice } : {}),
        ...(speaks ? { speaker: speaker === "actor" ? "actor" as const : "narrator" as const } : {}), ...(actor ? { actor, actorDescription: actorDescription.trim() } : {}),
      }, ctl.signal)
        .then(setCheck).catch(() => undefined).finally(() => { if (!ctl.signal.aborted) setChecking(false); });
    }, 700);
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [product.id, scene, words, hasVoice, voice, speaks, speaker, actor, actorDescription]);

  const coverage = useMemo(() => {
    const sec = spokenLength(words) / THAI_CHARS_PER_SEC;
    const ratioOf = sec / seconds;
    const status = !words ? "none" : ratioOf < 0.7 ? "short" : ratioOf > 0.97 ? "long" : "ok";
    return { sec, ratio: ratioOf, status };
  }, [words, seconds]);

  const blocked = !!check?.blocked;
  const warnCount = check?.hits.filter((h) => h.level === "warn").length ?? 0;
  const step1Done = total > 0;
  const step3Done = scene.trim().length > 0 && (!speaks || (options.voiceAvailable && hasVoice && words.length > 0)) && !blocked;
  const videoPoints = draft ? options.draftPoints : options.videoPoints;
  const voicePoints = speaks && words && hasVoice ? options.voicePoints : 0;
  const canSubmit = !busy && step1Done && step3Done;

  const toggle = (imageId: string) => setPicked((list) => list.includes(imageId) ? list.filter((x) => x !== imageId) : list.length + extra.length < max ? [...list, imageId] : list);

  const write = async () => {
    if ((scene.trim() || voiceover.trim()) && !window.confirm("แทนที่ลำดับช็อตและบทพากย์ที่เขียนไว้ด้วยบทจาก AI?")) return;
    setWriting(true);
    try {
      const out = await marketplaceApi.promoScript(product.id, style, seconds);
      setScene(out.scene.slice(0, SCENE_MAX));
      setVoiceover(out.voiceover.slice(0, VOICE_MAX));
      setActor(out.actor);
      setActorDescription(out.actorDescription.slice(0, ACTOR_MAX));
      if (options.voiceAvailable && out.voiceover) setSpeaker(out.speaker === "actor" && out.actor === "human" ? "actor" : "narrator");
      const must = out.hits?.filter((h) => h.level === "must").length ?? 0;
      notify(must ? `AI เขียนบทแล้ว แต่มี ${must} คำที่ต้องแก้ก่อนสร้าง` : out.ai ? "AI เขียนบทให้แล้ว ตรวจและแก้ได้ก่อนสร้าง" : "ใส่บทตั้งต้นจากข้อมูลสินค้าแล้ว");
    } catch (e) {
      setFailure({ text: failText(e) });
      notify(failText(e));
    } finally {
      setWriting(false);
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setFailure(null);
    try {
      const created = await marketplaceApi.createPromoClip(product.id, {
        style, scene: scene.trim(), voiceover: words, actor, actorDescription: actor ? actorDescription.trim() : "",
        speaker: speaker === "actor" ? "actor" : "narrator", ...(words && hasVoice ? { voice } : {}),
        imageIds: picked, uploadIds: extra.map((img) => img.id), aspectRatio: ratio, durationSeconds: seconds, draft, idempotencyKey: key.current,
      });
      key.current = crypto.randomUUID();
      onCreated(created);
    } catch (e) {
      // Only a lost connection may be retried with the same key; any answer from the server means the
      // next try is a new request (otherwise it would replay the refused one).
      if (e instanceof MarketplaceApiError && e.status !== 0) key.current = crypto.randomUUID();
      const fixIn: Step | undefined = e instanceof MarketplaceApiError && ["VOICE_TOO_LONG", "RULE_MUST", "VOICE_REQUIRED", "VOICE_REJECTED", "PROMPT_TOO_LONG"].includes(e.code) ? 3 : undefined;
      setFailure({ text: failText(e), step: fixIn });
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };

  const voiceName = speaks ? (hasVoice ? (voice.templateId ? "เสียงจากเมนูเสียง" : "เลือกเสียงแล้ว") : "ยังไม่เลือกเสียง") : "";
  const summaries: Record<Step, string> = {
    1: `${total} รูป`,
    2: [styleInfo?.label, actor ? `${actor === "animal" ? "สัตว์" : "คน"}ใช้จริง${actorDescription ? ` · ${actorDescription}` : ""}` : "โชว์สินค้า", `${seconds} วิ · ${ratio}`].filter(Boolean).join(" · "),
    3: !scene.trim() ? "ยังไม่มีบท" : [SPEAKER_LABEL[speaker], speaks && voiceName, blocked ? "มีคำต้องแก้" : warnCount ? `คำเตือน ${warnCount}` : "ผ่านการตรวจคำ"].filter(Boolean).join(" · "),
    4: "",
  };

  return (
    <div className={m.flow} aria-label="สร้างคลิปโปรโมทจากรูปสินค้า">

      <FlowStep n={1} title="รูปสินค้า" summary={summaries[1]} step={step} done={step1Done} onOpen={setStep}>
        {product.images.length > 0 ? (
          <div className={m.shots} role="group" aria-label="เลือกรูปสินค้า">
            {product.images.map((img) => {
              const order = picked.indexOf(img.id);
              return (
                <button key={img.id} type="button" className={`${m.shot} ${m.pick}`} aria-pressed={order >= 0} onClick={() => toggle(img.id)}
                  aria-label={order >= 0 ? `เลิกใช้รูปนี้ (ลำดับ ${order + 1})` : "ใช้รูปนี้"}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would cache it past expiry */}
                  <img src={img.url} alt="" />
                  {order >= 0 && <span className={m.pickBadge}>{order + 1}</span>}
                </button>
              );
            })}
          </div>
        ) : <p className={m.notice}>สินค้านี้ยังไม่มีรูป แนบรูปสินค้าอย่างน้อย 1 รูป</p>}
        <small className={m.hint}>แนบรูปเพิ่มเฉพาะคลิปนี้ได้ (ไม่บันทึกลงสินค้า) เช่น มุมอื่น ฉลาก แพ็กเกจ · รวมไม่เกิน {max} รูป</small>
        <ImagePicker images={extra} max={Math.max(0, max - picked.length)} onChange={setExtra} onError={notify} label="แนบรูปสินค้าเพิ่ม" />
        <small className={m.hint}>ใช้รูปสินค้าจริงที่เห็นชัด สินค้าชิ้นเดียว ไม่มีโลโก้ร้านหรือลายน้ำ AI จะคงรูปทรง สี และฉลากตามรูป</small>
        <Next disabled={!step1Done} onClick={() => setStep(2)} />
      </FlowStep>

      <FlowStep n={2} title="แนวคลิป" summary={summaries[2]} step={step} done={step > 2} onOpen={setStep}>
        <div className={m.field}>
          <span className={m.label}>สไตล์</span>
          <div className={w.chips}>{options.styles.map((s) => <button key={s.key} type="button" aria-pressed={style === s.key} onClick={() => setStyle(s.key)}>{s.label}</button>)}</div>
          <small className={m.hint}>{styleInfo?.description}</small>
        </div>
        <div className={m.field}>
          <span className={m.label}>ใครใช้สินค้าในคลิป</span>
          <div className={w.chips}>{ACTORS.map((a) => <button key={a.key || "none"} type="button" aria-pressed={actor === a.key} onClick={() => setActor(a.key)}>{a.label}</button>)}</div>
          {actor && <input className={m.input} value={actorDescription} maxLength={ACTOR_MAX} placeholder={ACTOR_HINT[actor]} aria-label={actor === "animal" ? "สัตว์ที่ใช้สินค้า" : "กลุ่มเป้าหมายที่ใช้สินค้า"} onChange={(e) => setActorDescription(e.target.value)} />}
          <small className={m.hint}>{actor === "human" ? "มีช็อตคนใช้สินค้าจริง เช่น รองเท้าเห็นเท้าสวมเดิน เสื้อผ้ามีคนสวม (คนสมมติ ไม่ใช่คนดัง)"
            : actor === "animal" ? "มีช็อตสัตว์ใช้สินค้าจริง และคงเป็นสัตว์ตามสายพันธุ์" : "คลิปจะโชว์เฉพาะตัวสินค้า"}</small>
        </div>
        <div className={m.field}>
          <span className={m.label}>ความยาวและสัดส่วน</span>
          <div className={w.chips}>{SECONDS.filter((n) => n >= options.minSeconds && n <= options.maxSeconds).map((n) => <button key={n} type="button" aria-pressed={seconds === n} onClick={() => setSeconds(n)}>{n} วินาที</button>)}</div>
          <div className={w.chips}>{options.aspectRatios.map((r) => <button key={r} type="button" aria-pressed={ratio === r} onClick={() => setRatio(r)}>{RATIO_LABEL[r] ?? r}</button>)}</div>
        </div>
        <Next onClick={() => setStep(3)} />
      </FlowStep>

      <FlowStep n={3} title="บทและเสียง" summary={summaries[3]} step={step} done={step > 3 && step3Done} onOpen={setStep}>
        <button type="button" className={`${w.secondary} ${w.block}`} onClick={() => void write()} disabled={writing}>
          {writing ? <Loader2 className={m.spin} aria-hidden /> : <Sparkles aria-hidden />}
          {options.scriptAvailable ? "ให้ AI เขียนบท ใครพูด และผู้ใช้ในคลิป" : "ใส่บทตั้งต้นจากข้อมูลสินค้า"}
        </button>
        {failure && <FailureNote failure={{ text: failure.text }} onFix={setStep} />}
        <label className={w.field}><span className={w.fieldRow}>ลำดับช็อต<span className={w.counter}>{scene.length}/{SCENE_MAX}</span></span>
          <textarea value={scene} maxLength={SCENE_MAX} style={{ minHeight: 130 }} placeholder={"ช็อต 1: ฮุก 3 วินาทีแรก เห็นสินค้าชัด\nช็อต 2: ผู้ใช้ใช้สินค้าจริง\nช็อต 3: สินค้าเต็มเฟรม"} onChange={(e) => setScene(e.target.value)} />
        </label>

        <div className={m.field}>
          <span className={m.label}><Mic aria-hidden className={m.inlineIcon} />ใครพูดในคลิป</span>
          <div className={w.chips}>
            {(["none", "narrator", "actor"] as Speaker[]).map((s) => (
              <button key={s} type="button" aria-pressed={speaker === s} onClick={() => setSpeaker(s)}
                disabled={(s !== "none" && !options.voiceAvailable) || (s === "actor" && actor !== "human")}>{SPEAKER_LABEL[s]}</button>
            ))}
          </div>
          <small className={m.hint}>{!options.voiceAvailable ? "ระบบเสียงพากย์ยังไม่พร้อมใช้งาน คลิปจะมีแต่เพลง"
            : speaker === "actor" ? "คนในคลิปพูดกับกล้องแบบรีวิว ปากขยับตามคำพูด"
            : speaker === "narrator" ? "เสียงบรรยายนอกจอ ไม่มีคนในคลิปขยับปาก"
            : actor !== "human" ? "เลือก “คน” ในขั้นแนวคลิปก่อน ถ้าอยากให้คนในคลิปพูด" : "คลิปมีแต่เพลงและเสียงสินค้า"}</small>
        </div>

        {speaks && options.voiceAvailable && (
          <>
            <CharacterVoicePicker value={voice} onChange={setVoice} required legend={speaker === "actor" ? "เสียงของคนในคลิป" : "เสียงของผู้บรรยาย"}
              designName={(speaker === "actor" ? `${actorDescription || "คนในคลิป"}` : `ผู้บรรยาย ${product.name}`).slice(0, 40)} />
            <label className={w.field}><span className={w.fieldRow}>{speaker === "actor" ? "สิ่งที่คนในคลิปพูด" : "บทบรรยาย"}<span className={w.counter}>{voiceover.length}/{VOICE_MAX}</span></span>
              <textarea value={voiceover} maxLength={VOICE_MAX} style={{ minHeight: 80 }} placeholder={speaker === "actor" ? "เช่น ใครหารองเท้าแตะใส่สบายอยู่ ลองคู่นี้ดู พื้นหนานุ่มมาก กดตะกร้าดูรายละเอียดได้เลย" : "สิ่งที่ผู้บรรยายพูด"} onChange={(e) => setVoiceover(e.target.value)} />
            </label>
            {hasVoice && check?.voiceGender && (
              <small className={m.hint}>
                เสียงที่เลือกเป็นเสียง{check.voiceGender === "male" ? "ผู้ชาย" : "ผู้หญิง"}
                {speaker === "actor" ? ` · คนที่พูดในคลิปต้องเป็น${check.voiceGender === "male" ? "ผู้ชาย" : "ผู้หญิง"} และลงท้ายด้วย “${check.voiceGender === "male" ? "ครับ" : "ค่ะ"}” หรือไม่ใส่คำลงท้าย` : ` · ลงท้ายด้วย “${check.voiceGender === "male" ? "ครับ" : "ค่ะ"}” หรือไม่ใส่คำลงท้าย`}
              </small>
            )}
            <Coverage sec={coverage.sec} seconds={seconds} status={coverage.status} ratio={coverage.ratio} />
            {!hasVoice && words && <p className={m.notice}>เลือกเสียงด้านบนก่อน ระบบจะพูดบทนี้ด้วยเสียงนั้น</p>}
          </>
        )}

        <RulePanel check={check} checking={checking} empty={!scene.trim() && !words} />
        <Next disabled={!step3Done} onClick={() => setStep(4)} label={blocked ? "แก้คำที่เสี่ยงก่อน" : undefined} />
      </FlowStep>

      <FlowStep n={4} title="ตรวจและสร้าง" summary="" step={step} done={false} onOpen={(n) => step3Done && step1Done && setStep(n)}>
        {from && (
          <>
            <p className={m.notice}>ใช้ค่าเดิมจากคลิปก่อนทั้งหมด กดสร้างได้เลย หรือเปิดขั้นด้านบนเพื่อแก้ คลิปเดิมยังอยู่จนกว่าคุณจะลบ</p>
            {lostImages > 0 && <p className={m.notice}>รูป {lostImages} รูปที่คลิปเดิมใช้ไม่อยู่ในรูปสินค้าแล้ว ถ้าต้องการใช้ให้แนบใหม่ในขั้นรูปสินค้า</p>}
            <button type="button" className={`${w.secondary} ${w.block}`} onClick={() => void write()} disabled={writing || busy}>
              {writing ? <Loader2 className={m.spin} aria-hidden /> : <Sparkles aria-hidden />}{writing ? "AI กำลังเขียนบท…" : options.scriptAvailable ? "ให้ AI เขียนบทใหม่ก่อน" : "ใส่บทตั้งต้นใหม่"}
            </button>
          </>
        )}
        <dl className={m.review}>
          <div><dt>รูปสินค้า</dt><dd>{total} รูป</dd></div>
          <div><dt>แนวคลิป</dt><dd>{summaries[2]}</dd></div>
          <div><dt>ใครพูด</dt><dd>{SPEAKER_LABEL[speaker]}{speaks && words ? ` · ${spokenLength(words)} ตัวอักษร ≈ ${coverage.sec.toFixed(0)} วิ` : ""}</dd></div>
          {from && words && <div><dt>บทพูด</dt><dd>{words}</dd></div>}
          <div><dt>ตรวจคำโฆษณา</dt><dd>{blocked ? "มีคำต้องแก้" : warnCount ? `ผ่าน · มีคำเตือน ${warnCount} จุด` : "ผ่าน"}</dd></div>
        </dl>
        <label className={m.check}>
          <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />
          <span>ร่างก่อน 480p (ถูกกว่า) ดูผลแล้วค่อยกด “ทำเป็นวิดีโอจริง” เป็น 1080p</span>
        </label>
        <div className={m.cost}>
          <span>วิดีโอ{draft ? "ร่าง" : " 1080p"}</span><b>{videoPoints} พอยต์</b>
          {voicePoints > 0 && <><span>เสียงพากย์</span><b>{voicePoints} พอยต์</b></>}
          <span className={m.costTotal}>รวม</span><b className={m.costTotal}>{videoPoints + voicePoints} พอยต์</b>
        </div>
        <p className={m.notice}>คลิปสร้างด้วย AI ตรวจว่าสินค้าตรงกับของจริงก่อนโพสต์ และตอนโพสต์ให้เปิดป้าย “AI-generated” กับ “Commercial content” ใน TikTok และ “AI-generated” ใน Shopee Video</p>
        <button type="button" className={`${w.primary} ${w.block}`} disabled={!canSubmit || writing} onClick={() => void submit()}>
          {busy ? <Loader2 className={m.spin} aria-hidden /> : from ? <RefreshCw aria-hidden /> : <Wand2 aria-hidden />}{busy && voicePoints ? "กำลังสร้างเสียงพากย์…" : `${from ? "เจนใหม่" : "สร้างคลิปโปรโมท"} · ${videoPoints + voicePoints} พอยต์`}
        </button>
        {failure && <FailureNote failure={failure} onFix={(n) => { setStep(n); }} />}
      </FlowStep>
    </div>
  );
}

function FlowStep({ n, title, summary, step, done, onOpen, children }: {
  n: Step; title: string; summary: string; step: Step; done: boolean; onOpen: (n: Step) => void; children: ReactNode;
}) {
  const open = step === n;
  return (
    <section className={m.flowStep} data-open={open} aria-label={title}>
      <button type="button" className={m.flowHead} aria-expanded={open} onClick={() => onOpen(n)}>
        <span className={m.flowNum} data-done={done && !open}>{done && !open ? <Check aria-hidden /> : n}</span>
        <span className={m.flowTitle}>{title}{!open && summary && <small>{summary}</small>}</span>
        {!open && <ChevronDown aria-hidden className={m.flowChevron} />}
      </button>
      {open && <div className={m.flowBody}>{children}</div>}
    </section>
  );
}

function FailureNote({ failure, onFix }: { failure: { text: string; step?: Step }; onFix: (n: Step) => void }) {
  return (
    <div className={m.failure} role="alert">
      <span>{failure.text}</span>
      {failure.step && <button type="button" className={m.failureFix} onClick={() => onFix(failure.step!)}>แก้บทและเสียง</button>}
    </div>
  );
}

function Next({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label?: string }) {
  return <button type="button" className={`${w.primary} ${w.block}`} disabled={disabled} onClick={onClick}>{label ?? "ถัดไป"}</button>;
}

function Coverage({ sec, seconds, status, ratio }: { sec: number; seconds: number; status: string; ratio: number }) {
  if (status === "none") return null;
  const text = status === "short" ? `บทสั้นไป (≈${sec.toFixed(0)} จาก ${seconds} วิ) อาจมีช่วงเงียบ ควรพูดราว ${Math.round(seconds * 0.8)}-${seconds - 1} วิ`
    : status === "long" ? `บทยาวไป (≈${sec.toFixed(0)} จาก ${seconds} วิ) อาจพูดไม่จบ ตัดให้สั้นลงหรือเพิ่มความยาวคลิป`
    : `ความยาวบทพอดี (≈${sec.toFixed(0)} จาก ${seconds} วิ)`;
  return (
    <div className={m.coverage} data-status={status}>
      <div className={m.bar}><span style={{ width: `${Math.min(100, Math.round(ratio * 100))}%` }} /></div>
      <small>{text}</small>
    </div>
  );
}

const WHERE: Record<RuleHit["where"], string> = { voiceover: "บทพูด", scene: "ลำดับช็อต" };

function RulePanel({ check, checking, empty }: { check: PromoCheck | null; checking: boolean; empty: boolean }) {
  if (empty) return null;
  const hits = check?.hits ?? [];
  return (
    <div className={m.rules} data-state={check?.blocked ? "must" : hits.length ? "warn" : "ok"} aria-live="polite">
      <div className={m.rulesHead}>
        {checking ? <Loader2 className={m.spin} aria-hidden /> : hits.length ? <AlertTriangle aria-hidden /> : <ShieldCheck aria-hidden />}
        <b>{check?.blocked ? "มีคำที่ต้องแก้ก่อนสร้าง" : hits.length ? "ผ่าน แต่มีคำที่ควรตรวจ" : "ไม่พบคำเสี่ยงผิดกฎโฆษณา"}</b>
      </div>
      {hits.length > 0 && (
        <ul>
          {hits.map((h, i) => (
            <li key={`${h.ruleId}-${h.where}-${h.match}-${i}`} data-level={h.level}>
              <span className={m.ruleTag}>{h.level === "must" ? "ต้องแก้" : "เตือน"} · {WHERE[h.where]}</span>
              <span>“{h.match}” — {h.message}</span>
              <small>แนะนำ: {h.suggestion}</small>
            </li>
          ))}
        </ul>
      )}
      {check?.ownVoice && <small className={m.hint}>ใช้เสียงจริงของคุณ จึงพูดเล่าประสบการณ์ใช้เองได้</small>}
      <small className={m.hint}>ตรวจตามกฎ สคบ./อย./TikTok/Shopee แบบคำต้องห้าม ไม่ครอบคลุมทุกกรณี โปรดอ่านทวนเอง</small>
    </div>
  );
}
