import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL } from "@/components/legal/legal-info";

export const metadata: Metadata = {
  title: `ข้อกำหนดการใช้งาน — ${LEGAL.service}`,
  description: `ข้อตกลงระหว่างคุณกับ ${LEGAL.service} ในการใช้เครื่องมือสร้างวิดีโอด้วย AI และการส่งผลงานไปยังแพลตฟอร์มอื่น`,
};

function Thai() {
  return (
    <>
      <p>
        ข้อกำหนดนี้เป็นข้อตกลงระหว่างคุณกับ {LEGAL.service} เมื่อคุณสมัครหรือใช้บริการ ถือว่าคุณยอมรับข้อกำหนดนี้
        และ<Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
      </p>

      <h2>บริการของเรา</h2>
      <p>
        {LEGAL.service} ช่วยสร้างวิดีโอ เสียงพากย์ และแคปชันด้วย AI จากรูปและข้อความที่คุณให้มา และช่วยส่งผลงานไปยังแพลตฟอร์มที่คุณเชื่อมต่อ เช่น TikTok
        ฟีเจอร์บางส่วนอาจมีโควตาหรือค่าใช้จ่าย ซึ่งจะแสดงให้เห็นก่อนใช้งาน
      </p>

      <h2>บัญชีของคุณ</h2>
      <ul>
        <li>คุณต้องมีอายุ 18 ปีขึ้นไป และให้ข้อมูลที่ถูกต้อง</li>
        <li>คุณรับผิดชอบการใช้งานทั้งหมดที่เกิดจากบัญชีของคุณ และต้องเก็บรหัสผ่านเป็นความลับ</li>
      </ul>

      <h2>เนื้อหาของคุณ</h2>
      <ul>
        <li>รูป บทพูด เสียง และผลงานที่สร้างจากสิ่งเหล่านั้นเป็นของคุณ</li>
        <li>คุณอนุญาตให้เราเก็บ ประมวลผล และส่งเนื้อหาเหล่านั้นเท่าที่จำเป็นเพื่อให้บริการตามที่คุณสั่ง</li>
        <li>คุณต้องมีสิทธิ์ในทุกอย่างที่อัปโหลด รวมถึงได้รับความยินยอมจากเจ้าของเสียงหรือใบหน้าที่ใช้</li>
      </ul>

      <h2>สิ่งที่ห้ามทำ</h2>
      <ul>
        <li>ปลอมเป็นบุคคลหรือแบรนด์อื่น หรือเลียนเสียงผู้อื่นโดยไม่ได้รับอนุญาต</li>
        <li>โฆษณาเกินจริง ให้ข้อมูลเท็จเรื่องสินค้า ราคา หรือผลลัพธ์</li>
        <li>สร้างเนื้อหาที่ผิดกฎหมาย ละเมิดลิขสิทธิ์ หรือขัดกับกฎของแพลตฟอร์มปลายทาง</li>
        <li>เจาะระบบ ใช้งานแบบอัตโนมัติเกินขอบเขต หรือพยายามเลี่ยงโควตา</li>
      </ul>

      <h2>เนื้อหาที่สร้างด้วย AI และการโฆษณา</h2>
      <p>
        ผลงานที่สร้างด้วย AI อาจไม่ตรงตามที่คาดหวังหรือมีข้อผิดพลาด คุณควรตรวจทุกครั้งก่อนเผยแพร่ เมื่อโพสต์ คุณต้องติดป้ายว่าเป็นเนื้อหาที่สร้างด้วย AI
        และเปิดเผยว่าเป็นโฆษณาหรือลิงก์ affiliate ตามที่กฎหมายและกฎของแพลตฟอร์มกำหนด ระบบช่วยใส่ป้ายและข้อความเปิดเผยให้ แต่ความรับผิดชอบในการเผยแพร่เป็นของคุณ
      </p>

      <h2>แพลตฟอร์มภายนอก</h2>
      <p>
        เมื่อคุณเชื่อมต่อ TikTok, Shopee, Lazada หรือแพลตฟอร์มอื่น การใช้งานแพลตฟอร์มนั้นอยู่ภายใต้ข้อกำหนดของแพลตฟอร์มนั้นด้วย
        เราส่งผลงานไปเฉพาะเมื่อคุณกดสั่ง และไม่รับผิดชอบต่อการตัดสินใจของแพลตฟอร์ม เช่น การลบโพสต์ การจำกัดการมองเห็น หรือค่าคอมมิชชันที่จ่ายจริง
        ค่าคอมมิชชันและราคาที่แสดงในระบบเป็นเพียงการประมาณ
      </p>

      <h2>การระงับและการยกเลิก</h2>
      <p>คุณเลิกใช้และขอลบบัญชีได้ทุกเมื่อ เราอาจระงับหรือปิดบัญชีที่ละเมิดข้อกำหนดนี้ หรือที่ทำให้ผู้อื่นหรือระบบเสียหาย</p>

      <h2>การปฏิเสธความรับผิด</h2>
      <p>
        เราให้บริการ &ldquo;ตามสภาพ&rdquo; และไม่รับประกันว่าบริการจะทำงานได้ตลอดเวลาหรือไม่มีข้อผิดพลาด
        ภายในขอบเขตที่กฎหมายอนุญาต เราไม่รับผิดต่อความเสียหายทางอ้อม หรือการสูญเสียรายได้ที่เกิดจากการใช้บริการ
      </p>

      <h2>การเปลี่ยนแปลงข้อกำหนด</h2>
      <p>เราอาจแก้ไขข้อกำหนดนี้ และจะแก้วันที่ด้านบน หากคุณใช้บริการต่อหลังการเปลี่ยนแปลง ถือว่ายอมรับข้อกำหนดฉบับใหม่</p>

      <h2>กฎหมายที่ใช้บังคับ</h2>
      <p>ข้อกำหนดนี้อยู่ภายใต้กฎหมายไทย</p>

      <h2>ติดต่อเรา</h2>
      <p>สอบถามเรื่องข้อกำหนดได้ที่ {LEGAL.contactEmail}</p>
    </>
  );
}

function English() {
  return (
    <>
      <p>
        These terms are an agreement between you and {LEGAL.service}. By signing up or using the service you accept them and
        our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>The service</h2>
      <p>
        {LEGAL.service} uses AI to create videos, voiceovers and captions from the photos and text you provide, and helps you send them to platforms you
        connect, such as TikTok. Some features may have quotas or fees, which are shown before you use them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older and give accurate information.</li>
        <li>You are responsible for all activity on your account and for keeping your password secret.</li>
      </ul>

      <h2>Your content</h2>
      <ul>
        <li>Your photos, scripts, voice and the output created from them belong to you.</li>
        <li>You let us store, process and transmit that content only as needed to provide the service you request.</li>
        <li>You must have the rights to everything you upload, including consent from anyone whose voice or face you use.</li>
      </ul>

      <h2>What you may not do</h2>
      <ul>
        <li>Impersonate another person or brand, or clone someone&apos;s voice without permission.</li>
        <li>Make false or exaggerated claims about products, prices or results.</li>
        <li>Create unlawful or infringing content, or content that breaks the destination platform&apos;s rules.</li>
        <li>Attack the service, automate it beyond normal use, or try to get around quotas.</li>
      </ul>

      <h2>AI-generated content and advertising</h2>
      <p>
        AI output can be inaccurate or unexpected, so review it before publishing. When you post, you must label AI-generated content and disclose ads
        or affiliate links as the law and platform rules require. We help add these labels, but you are responsible for what you publish.
      </p>

      <h2>Third-party platforms</h2>
      <p>
        When you connect TikTok, Shopee, Lazada or another platform, its own terms also apply. We send content only when you ask, and we are not
        responsible for platform decisions such as removing posts, limiting reach or the commission actually paid. Commission and prices shown in the
        service are estimates.
      </p>

      <h2>Suspension and termination</h2>
      <p>You can stop using the service and request account deletion at any time. We may suspend or close accounts that break these terms or harm others or the service.</p>

      <h2>Disclaimer</h2>
      <p>
        The service is provided &ldquo;as is&rdquo;, without a guarantee that it will always be available or error-free. To the extent the law allows, we are
        not liable for indirect damages or lost income arising from your use of the service.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms and will change the date above. Continuing to use the service after a change means you accept the new terms.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of Thailand.</p>

      <h2>Contact</h2>
      <p>Questions about these terms: {LEGAL.contactEmail}</p>
    </>
  );
}

export default function TermsPage() {
  return <LegalPage kind="terms" title="ข้อกำหนดการใช้งาน" titleEn="Terms of Service" th={<Thai />} en={<English />} />;
}
