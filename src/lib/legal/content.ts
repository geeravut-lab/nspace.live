// ข้อกำหนดและนโยบายความเป็นส่วนตัว — ฉบับร่างสำหรับเฟส 1 (ต้องให้ที่ปรึกษากฎหมายตรวจก่อนเปิดเชิงพาณิชย์)
export type LegalDoc = { title: string; sections: { h: string; p: string[] }[] };

export const TERMS: Record<"th" | "en", LegalDoc> = {
  th: {
    title: "ข้อกำหนดการใช้งาน",
    sections: [
      { h: "1. บริการของ NSpace", p: ["NSpace.live เป็นแพลตฟอร์มสำหรับค้นหา เสนอขาย และให้เช่าอสังหาริมทรัพย์ NSpace เป็นตัวกลางแสดงข้อมูลและอำนวยความสะดวก ไม่ได้เป็นคู่สัญญาซื้อขายหรือเช่าระหว่างผู้ใช้ เว้นแต่ระบุไว้เป็นอย่างอื่นเป็นลายลักษณ์อักษร"] },
      { h: "2. บัญชีและบทบาท", p: ["คุณต้องให้ข้อมูลที่ถูกต้องและรักษาความปลอดภัยของบัญชี บทบาท “ผู้ซื้อ/ผู้เช่า” และ “เจ้าของทรัพย์” เลือกเองได้ ส่วนบทบาทนายหน้าและทีมงานต้องผ่านการยืนยันหรือได้รับอนุมัติจากผู้ดูแลระบบ"] },
      { h: "3. ประกาศอสังหาริมทรัพย์", p: ["ผู้ลงประกาศรับรองว่ามีสิทธิ์เสนอทรัพย์นั้นและข้อมูลเป็นความจริง ป้าย “ตรวจโฉนดแล้ว/ยืนยันตัวตนแล้ว” แสดงเมื่อเจ้าหน้าที่ตรวจเอกสารเท่านั้น พร้อมวันที่ตรวจ และไม่ใช่การรับประกันกรรมสิทธิ์ ผู้ซื้อควรตรวจสอบที่สำนักงานที่ดินก่อนทำธุรกรรมเสมอ"] },
      { h: "4. การเช่าระยะสั้น", p: ["การให้เช่าที่พักน้อยกว่า 30 วันอาจเข้าข่ายธุรกิจโรงแรมตามกฎหมาย NSpace เปิดรูปแบบนี้เฉพาะทรัพย์ที่ระบุเลขใบอนุญาตหรือเลขรับแจ้งและผ่านการตรวจแล้ว"] },
      { h: "5. ฮวงจุ้ยและคะแนน Match", p: ["คะแนนฮวงจุ้ยและ Match Score เป็นดัชนีตามหลักความเชื่อและวัฒนธรรม ไม่ใช่ข้อเท็จจริงทางวิทยาศาสตร์ ไม่รับประกันสุขภาพ ความร่ำรวย หรือผลลัพธ์ใด ๆ และไม่แทนการตรวจสอบทางวิศวกรรมหรือกฎหมาย"] },
      { h: "6. การใช้งานที่ห้าม", p: ["ห้ามลงข้อมูลเท็จ ปลอมเอกสาร แอบอ้างตัวตน ส่งข้อความรบกวน หรือใช้ระบบเพื่อกิจกรรมที่ผิดกฎหมาย NSpace อาจระงับประกาศหรือบัญชีที่ฝ่าฝืน"] },
      { h: "7. ข้อจำกัดความรับผิด", p: ["NSpace ให้บริการตามสภาพ และจำกัดความรับผิดเท่าที่กฎหมายอนุญาต การเปลี่ยนแปลงข้อกำหนดที่สำคัญจะแจ้งและขอความยินยอมใหม่"] },
    ],
  },
  en: {
    title: "Terms of Use",
    sections: [
      { h: "1. The NSpace service", p: ["NSpace.live is a platform for searching, listing and renting property. NSpace is an intermediary that displays information and facilitates contact; it is not a party to sale or rental contracts between users unless agreed in writing."] },
      { h: "2. Accounts and roles", p: ["You must provide accurate information and keep your account secure. The “buyer/renter” and “property owner” roles are self-selected; agent and team roles require verification or admin approval."] },
      { h: "3. Property listings", p: ["Listers warrant they are entitled to offer the property and that the information is true. “Title verified / identity verified” badges appear only after staff review documents, with the review date, and are not a guarantee of ownership. Buyers should always check at the Land Office before transacting."] },
      { h: "4. Short stays", p: ["Renting accommodation for fewer than 30 days may be a hotel business under Thai law. NSpace enables this model only for properties with a verified licence or notification number."] },
      { h: "5. Feng shui and Match Score", p: ["Feng shui scores and the Match Score are a belief- and culture-based index, not scientific fact. They do not guarantee health, wealth or any outcome and do not replace engineering or legal checks."] },
      { h: "6. Prohibited use", p: ["Do not post false information, forge documents, impersonate others, harass users or use the service for unlawful activity. NSpace may suspend listings or accounts that breach these terms."] },
      { h: "7. Liability", p: ["The service is provided as is and liability is limited to the extent permitted by law. Material changes to these terms will be notified and consent requested again."] },
    ],
  },
};

export const PRIVACY: Record<"th" | "en", LegalDoc> = {
  th: {
    title: "นโยบายความเป็นส่วนตัว (PDPA)",
    sections: [
      { h: "1. ข้อมูลที่เราเก็บ", p: ["ข้อมูลบัญชี (อีเมลหรือรหัสผู้ให้บริการ Google/LINE-Aivora, ชื่อที่แสดง, รูปโปรไฟล์), บทบาท, ภาษา, ประวัติความยินยอม และข้อมูลการใช้งานเชิงสถิติที่ไม่ระบุเนื้อหาส่วนตัว ในเฟสถัดไปอาจรวมข้อมูลทรัพย์ เอกสารยืนยัน และวันเวลาเกิดสำหรับฮวงจุ้ย ซึ่งจะขอความยินยอมแยกเรื่องก่อนเสมอ สถิติการใช้งานแบบไม่ระบุตัวตน: เราบันทึกว่าเมนูหรือเครื่องมือใดถูกใช้ ทรัพย์ใดถูกเปิดดู และเงื่อนไขการค้นหา (เช่น ประเภททรัพย์ จังหวัด ช่วงราคา) โดยไม่เก็บ IP คุกกี้ หรือข้อความที่คุณพิมพ์ ผู้เยี่ยมชมที่ยังไม่ล็อกอินนับแบบไม่ระบุตัวตน ไม่นับบอทและทีมงาน เก็บไว้ 13 เดือนแล้วลบอัตโนมัติ และผู้ดูแลระบบเห็นเฉพาะยอดรวม บริการ (เฟส 12): เมื่อคุณใช้บริการรีโนเวต/ภูมิทัศน์/ถมที่ เราเก็บคำขอ ใบเสนอราคา สัญญา งวดเงิน รูปหน้างานและรูปหลักฐานการตรวจรับในที่เก็บส่วนตัว เห็นได้เฉพาะคุณ ผู้ให้บริการของใบงานนั้น และทีมงาน NSpace ที่ต้องตรวจสอบ เก็บตามอายุประกันของงานและตามที่กฎหมายกำหนด ภาพถ่ายในบ้านอาจมีข้อมูลส่วนบุคคล กรุณาหลีกเลี่ยงการถ่ายใบหน้าหรือเอกสารส่วนตัวโดยไม่จำเป็น"] },
      { h: "2. วัตถุประสงค์และฐานทางกฎหมาย", p: ["ให้บริการและยืนยันตัวตน (สัญญา), ความปลอดภัยและป้องกันการฉ้อโกง (ประโยชน์โดยชอบด้วยกฎหมาย), ข่าวสารการตลาดและการวิเคราะห์ฮวงจุ้ยส่วนบุคคล (ความยินยอม ถอนได้ทุกเมื่อ)"] },
      { h: "3. การเก็บรักษาและความปลอดภัย", p: ["ข้อมูลเก็บบนบริการคลาวด์ (Supabase ภูมิภาคโตเกียว และ Vercel) เอกสารสำคัญเก็บในพื้นที่ส่วนตัว เข้ารหัส และมีบันทึกการเข้าถึง ประวัติความปลอดภัย (audit) ไม่เก็บข้อมูลส่วนบุคคล"] },
      { h: "4. สิทธิของคุณ", p: ["คุณขอเข้าถึง ดาวน์โหลด แก้ไข ถอนความยินยอม และลบบัญชีได้เองที่หน้า “ความเป็นส่วนตัวและข้อมูลของฉัน” หรือขอผ่านช่องทางติดต่อเจ้าหน้าที่คุ้มครองข้อมูล"] },
      { h: "5. การเปิดเผยข้อมูล", p: ["เราไม่ขายข้อมูลส่วนบุคคล เปิดเผยเฉพาะผู้ประมวลผลที่จำเป็น (โฮสติ้ง ฐานข้อมูล ผู้ให้บริการแจ้งเตือน) ภายใต้สัญญาประมวลผลข้อมูล หรือเมื่อกฎหมายกำหนด"] },
      { h: "6. เหตุละเมิดข้อมูล", p: ["หากเกิดเหตุละเมิดที่มีความเสี่ยงต่อสิทธิของคุณ เราจะแจ้งสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลภายใน 72 ชั่วโมงและแจ้งผู้ได้รับผลกระทบ"] },
    ],
  },
  en: {
    title: "Privacy Policy (PDPA)",
    sections: [
      { h: "1. Data we collect", p: ["Account data (email or Google / LINE-Aivora identifier, display name, profile picture), role, language, consent history and non-content usage statistics. In later phases this may include property data, verification documents and birth date/time for feng shui — always with separate consent first. Anonymous usage statistics: we record which menus or tools are used, which listings are viewed and the search filters used (e.g. property type, province, price band) without storing IP addresses, cookies or anything you type. Logged-out visitors are counted anonymously; bots and staff are excluded; data is kept for 13 months then deleted automatically; administrators see totals only. Services (phase 12): when you use renovation, landscaping or land-filling services we keep the request, quote, contract, payment instalments, site photos and inspection evidence in private storage visible only to you, the job's provider and NSpace staff who need to review it, for the warranty period and as the law requires. Photos taken inside a home may contain personal data — please avoid photographing faces or personal documents unnecessarily."] },
      { h: "2. Purposes and legal bases", p: ["Providing the service and verifying identity (contract), security and fraud prevention (legitimate interest), marketing and personal feng shui analysis (consent, withdrawable at any time)."] },
      { h: "3. Storage and security", p: ["Data is stored on cloud services (Supabase, Tokyo region, and Vercel). Sensitive documents are kept in private, encrypted storage with access logs. The security (audit) log holds no personal data."] },
      { h: "4. Your rights", p: ["You can access, download, correct, withdraw consent and delete your account yourself under “Privacy & my data”, or contact our data protection officer."] },
      { h: "5. Disclosure", p: ["We do not sell personal data. We disclose only to necessary processors (hosting, database, notification providers) under data processing agreements, or where the law requires."] },
      { h: "6. Data breaches", p: ["If a breach risks your rights we will notify Thailand’s Personal Data Protection Committee within 72 hours and inform affected users."] },
    ],
  },
};
