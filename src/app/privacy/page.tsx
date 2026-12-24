import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL } from "@/components/legal/legal-info";

export const metadata: Metadata = {
  title: `นโยบายความเป็นส่วนตัว — ${LEGAL.service}`,
  description: `วิธีที่ ${LEGAL.service} เก็บ ใช้ และปกป้องข้อมูลของคุณ รวมถึงข้อมูลจากบัญชี TikTok ที่คุณเชื่อมต่อ`,
};

function Thai() {
  return (
    <>
      <p>
        {LEGAL.service} เป็นเครื่องมือที่ช่วยเปลี่ยนรูปสินค้าและบทพูดของคุณเป็นวิดีโอโปรโมตด้วย AI และส่งต่อไปยังแพลตฟอร์มที่คุณเลือก
        นโยบายนี้อธิบายว่าเราเก็บข้อมูลอะไร ใช้ทำอะไร และคุณควบคุมข้อมูลของตัวเองได้อย่างไร
      </p>

      <h2>ข้อมูลที่เราเก็บ</h2>
      <ul>
        <li>ข้อมูลบัญชี เช่น ชื่อ อีเมล และข้อมูลที่ใช้เข้าสู่ระบบ</li>
        <li>เนื้อหาที่คุณอัปโหลดหรือพิมพ์ เช่น รูปสินค้า รายละเอียดสินค้า บทพูด ตัวอย่างเสียง และลิงก์สินค้าหรือลิงก์ affiliate</li>
        <li>ผลงานที่ระบบสร้างให้ เช่น วิดีโอ เสียงพากย์ และแคปชัน</li>
        <li>ข้อมูลการใช้งาน เช่น ประวัติงานที่สั่งสร้าง โควตาที่ใช้ และบันทึกข้อผิดพลาด เพื่อดูแลระบบให้ทำงานได้</li>
        <li>คุกกี้ที่จำเป็นสำหรับการเข้าสู่ระบบ และค่าที่เก็บในเบราว์เซอร์ เช่น โหมดสว่างหรือมืด</li>
      </ul>

      <h2>ข้อมูลจาก Google</h2>
      <p>
        เมื่อคุณเข้าสู่ระบบด้วย Google เราได้รับเฉพาะรหัสบัญชี ชื่อ อีเมล และสถานะการยืนยันอีเมลของคุณ เพื่อสร้างบัญชีและให้คุณเข้าสู่ระบบเท่านั้น
        เราไม่ได้รับรหัสผ่าน Google และไม่เข้าถึง Gmail, Drive หรือข้อมูลอื่นในบัญชี Google คุณยกเลิกการเชื่อมต่อได้ในการตั้งค่าความปลอดภัยของบัญชี Google
      </p>

      <h2>ข้อมูลจาก Facebook</h2>
      <p>
        เมื่อคุณเข้าสู่ระบบด้วย Facebook เราได้รับเฉพาะรหัสบัญชีสำหรับแอปของเรา ชื่อ อีเมล และข้อมูลโปรไฟล์สาธารณะที่คุณอนุญาต
        และเก็บเฉพาะรหัสบัญชี ชื่อ และอีเมล เพื่อสร้างบัญชีและให้คุณเข้าสู่ระบบเท่านั้น เราไม่ได้รับรหัสผ่าน Facebook ไม่เข้าถึงโพสต์ ข้อความ หรือรายชื่อเพื่อน
        และไม่โพสต์แทนคุณ คุณยกเลิกการเชื่อมต่อได้ในการตั้งค่า &ldquo;แอปและเว็บไซต์&rdquo; ของ Facebook และขอลบข้อมูลที่ได้จาก Facebook
        ได้โดยส่งอีเมลจากอีเมลของบัญชีมาที่ {LEGAL.contactEmail}
      </p>

      <h2>ข้อมูลจาก TikTok</h2>
      <p>เมื่อคุณเลือกเชื่อมต่อบัญชี TikTok และกดอนุญาตบนหน้าของ TikTok เราจะได้รับเฉพาะสิ่งที่คุณอนุญาต ได้แก่</p>
      <ul>
        <li>ข้อมูลโปรไฟล์พื้นฐาน (open ID, ชื่อที่แสดง และรูปโปรไฟล์) เพื่อแสดงว่าบัญชีไหนเชื่อมต่ออยู่</li>
        <li>สิทธิ์ส่งวิดีโอไปยังบัญชีของคุณ ทั้งแบบร่างให้คุณแก้และโพสต์เองในแอป TikTok หรือแบบโพสต์ตรงเมื่อคุณกดยืนยัน</li>
        <li>โทเคนการเข้าถึงที่ TikTok ออกให้ ซึ่งเราเก็บแบบเข้ารหัสและใช้เฉพาะเพื่อส่งวิดีโอที่คุณสั่งเท่านั้น</li>
      </ul>
      <p>
        เราไม่โพสต์อะไรแทนคุณโดยที่คุณไม่ได้กดสั่ง ไม่อ่านข้อความส่วนตัว และไม่ขายข้อมูลจาก TikTok
        คุณยกเลิกการเชื่อมต่อได้ทุกเมื่อในหน้าตั้งค่าของเรา หรือในการตั้งค่าแอป TikTok ส่วน &ldquo;จัดการแอป&rdquo; เมื่อยกเลิกแล้วเราจะลบโทเคนของบัญชีนั้น
      </p>

      <h2>เราใช้ข้อมูลเพื่อ</h2>
      <ul>
        <li>สร้างวิดีโอ เสียง และแคปชันตามที่คุณสั่ง</li>
        <li>ส่งผลงานไปยังแพลตฟอร์มที่คุณเลือกเมื่อคุณกดสั่ง</li>
        <li>ดูแลบัญชี ความปลอดภัย และป้องกันการใช้งานในทางที่ผิด</li>
        <li>ติดต่อคุณเรื่องบัญชีหรือการเปลี่ยนแปลงสำคัญของบริการ</li>
      </ul>

      <h2>การส่งข้อมูลให้ผู้อื่น</h2>
      <p>เราไม่ขายข้อมูลส่วนบุคคล เราส่งข้อมูลเท่าที่จำเป็นให้</p>
      <ul>
        <li>ผู้ให้บริการโมเดล AI ที่ประมวลผลรูป ข้อความ และเสียงเพื่อสร้างผลงาน</li>
        <li>ผู้ให้บริการคลาวด์ที่เก็บไฟล์และให้บริการระบบ</li>
        <li>แพลตฟอร์มที่คุณสั่งให้ส่งผลงานไป เช่น TikTok</li>
        <li>Cloudflare ซึ่งตรวจว่าผู้เข้าสู่ระบบหรือสมัครสมาชิกเป็นคนจริง (Turnstile) จากข้อมูลเบราว์เซอร์และหมายเลข IP</li>
        <li>หน่วยงานรัฐเมื่อกฎหมายกำหนด</li>
      </ul>

      <h2>การเก็บรักษาและการลบ</h2>
      <p>
        เราเก็บข้อมูลไว้ตราบเท่าที่บัญชีของคุณยังใช้งานอยู่ คุณลบผลงานแต่ละชิ้นได้เอง และขอลบบัญชีพร้อมข้อมูลทั้งหมดได้ทางอีเมลด้านล่าง
        เมื่อได้รับคำขอ เราจะลบข้อมูลภายในระยะเวลาที่เหมาะสม ยกเว้นส่วนที่กฎหมายกำหนดให้ต้องเก็บไว้
      </p>

      <h2>สิทธิของคุณ</h2>
      <p>
        ตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 คุณมีสิทธิขอเข้าถึง ขอสำเนา ขอแก้ไข ขอลบ ขอระงับหรือคัดค้านการใช้ข้อมูล
        ขอโอนย้ายข้อมูล และถอนความยินยอมได้ รวมถึงร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล
      </p>

      <h2>ความปลอดภัย</h2>
      <p>เราเข้ารหัสการรับส่งข้อมูล เก็บโทเคนของแพลตฟอร์มแบบเข้ารหัส และจำกัดสิทธิ์การเข้าถึงข้อมูลภายใน แต่ไม่มีระบบใดปลอดภัยได้ทั้งหมด</p>

      <h2>ผู้เยาว์</h2>
      <p>บริการนี้ไม่ได้มีไว้สำหรับผู้ที่อายุต่ำกว่า 18 ปี</p>

      <h2>การเปลี่ยนแปลงนโยบาย</h2>
      <p>หากเราเปลี่ยนนโยบายนี้ เราจะแก้วันที่ด้านบน และแจ้งในระบบเมื่อเป็นการเปลี่ยนแปลงสำคัญ</p>

      <h2>ติดต่อเรา</h2>
      <p>สอบถามหรือใช้สิทธิเรื่องข้อมูลส่วนบุคคลได้ที่ {LEGAL.contactEmail}</p>
    </>
  );
}

function English() {
  return (
    <>
      <p>
        {LEGAL.service} turns your product photos and scripts into AI promo videos and sends them to the platforms you choose.
        This policy explains what we collect, how we use it, and how you control it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details such as your name, email and sign-in information.</li>
        <li>Content you upload or type, such as product photos and details, scripts, voice samples, and product or affiliate links.</li>
        <li>Output we generate for you, such as videos, voiceovers and captions.</li>
        <li>Usage data such as job history, quota used and error logs, to keep the service running.</li>
        <li>Cookies needed to keep you signed in, and browser settings such as light or dark mode.</li>
      </ul>

      <h2>Data from Google</h2>
      <p>
        When you sign in with Google we receive only your account ID, name, email address and whether the email is verified, and use them only to
        create your account and sign you in. We never receive your Google password and have no access to Gmail, Drive or anything else in your Google
        account. You can remove the connection in your Google Account security settings.
      </p>

      <h2>Data from Facebook</h2>
      <p>
        When you log in with Facebook we receive only your account ID for our app, name, email address and the public profile information you
        allow. We keep only the ID, name and email, and use them only to create your account and sign you in. We never receive your Facebook
        password, have no access to your posts, messages or friends list, and never post for you. You can remove the connection in
        Facebook&rsquo;s &ldquo;Apps and Websites&rdquo; settings. To have the data we got from Facebook deleted, email {LEGAL.contactEmail} from
        your account&rsquo;s email address.
      </p>

      <h2>Data from TikTok</h2>
      <p>When you choose to connect your TikTok account and approve access on TikTok, we receive only what you approve:</p>
      <ul>
        <li>Basic profile info (open ID, display name and avatar), to show which account is connected.</li>
        <li>Permission to send videos to your account, either as drafts you finish and post in the TikTok app, or as direct posts after you confirm.</li>
        <li>Access tokens issued by TikTok, stored encrypted and used only to send the videos you ask us to send.</li>
      </ul>
      <p>
        We never post without your action, never read your messages, and never sell TikTok data. You can disconnect at any time in our settings
        or under Manage apps in the TikTok app; we then delete the tokens for that account.
      </p>

      <h2>How we use data</h2>
      <ul>
        <li>To generate the videos, audio and captions you request.</li>
        <li>To send your output to the platforms you choose, when you ask.</li>
        <li>To run your account, keep it secure and prevent abuse.</li>
        <li>To contact you about your account or important service changes.</li>
      </ul>

      <h2>Sharing</h2>
      <p>We do not sell personal data. We share only what is needed with:</p>
      <ul>
        <li>AI model providers that process images, text and audio to create your output.</li>
        <li>Cloud providers that store files and run the service.</li>
        <li>Platforms you tell us to send your output to, such as TikTok.</li>
        <li>Cloudflare, which checks from browser data and the IP address that a person is signing in or signing up (Turnstile).</li>
        <li>Authorities, when the law requires it.</li>
      </ul>

      <h2>Retention and deletion</h2>
      <p>
        We keep data while your account is active. You can delete individual items yourself, and request deletion of your account and all its data
        by email. We delete it within a reasonable time after your request, except where the law requires us to keep it.
      </p>

      <h2>Your rights</h2>
      <p>
        Under Thailand&apos;s Personal Data Protection Act B.E. 2562 (2019), you can ask to access, copy, correct, delete, restrict or object to the use of
        your data, request portability, withdraw consent, and complain to the Personal Data Protection Committee.
      </p>

      <h2>Security</h2>
      <p>We encrypt data in transit, store platform tokens encrypted, and limit internal access, though no system is perfectly secure.</p>

      <h2>Minors</h2>
      <p>The service is not intended for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date above and notify you in the app for significant changes.</p>

      <h2>Contact</h2>
      <p>For privacy questions or requests, email {LEGAL.contactEmail}.</p>
    </>
  );
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" title="นโยบายความเป็นส่วนตัว" titleEn="Privacy Policy" th={<Thai />} en={<English />} />;
}
