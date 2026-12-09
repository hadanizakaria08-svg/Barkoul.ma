import { useMemo, useState } from "react";

/**
 * Isolated Shield X lab UI.
 * Intentionally mock-only: no Supabase client, production API, credentials,
 * customer records, or real telemetry are connected here.
 */
const PANELS = [
  { id: "firewall", title: "الجدار الناري", subtitle: "محاكاة تصفية الطلبات", status: "MOCK DATA", metric: "98.7%", detail: "طلبات تجريبية سليمة / مرفوضة" },
  { id: "radar", title: "رادار التهديدات", subtitle: "دمج إشارات الشبكة والحسابات", status: "MOCK DATA", metric: "12", detail: "أحداث تجريبية قيد التحليل" },
  { id: "pegasus", title: "نموذج تهديدات التجسس المتقدم", subtitle: "مقاومة التصيد وسرقة الجلسات", status: "MOCK DATA", metric: "6/8", detail: "ضوابط وقائية في قائمة الفحص" },
  { id: "sensors", title: "مستشعرات الرصد", subtitle: "شبكة • هوية • ملفات • قاعدة بيانات", status: "MOCK DATA", metric: "4", detail: "قنوات محاكاة مترابطة" },
  { id: "vault", title: "الخزنة والتحصين", subtitle: "اختبارات RLS والنسخ والاستعادة", status: "MOCK DATA", metric: "3", detail: "اختبارات افتراضية" },
  { id: "phantom", title: "غرفة الطُعوم", subtitle: "سجلات اصطناعية لا تحتوي بيانات حقيقية", status: "MOCK DATA", metric: "3", detail: "موارد طُعم تجريبية" },
  { id: "evidence", title: "سلسلة الأدلة", subtitle: "تسلسل الأحداث والتحقق من سلامة الهاش", status: "MOCK DATA", metric: "100%", detail: "سلامة بيانات العرض التجريبية فقط" },
];

const EVENTS = [
  { time: "10:42:18", kind: "محاكاة جدار ناري", severity: "منخفض", message: "تم رفض طلب تجريبي بسبب بنية غير صالحة." },
  { time: "10:39:04", kind: "محاكاة هوية", severity: "متوسط", message: "تغيير جهاز افتراضي يتطلب إعادة تحقق." },
  { time: "10:35:51", kind: "محاكاة طُعم", severity: "تنبيه", message: "تم فتح سجل شحنات اصطناعي داخل المختبر." },
];

export default function ShieldLab() {
  const [active, setActive] = useState("radar");
  const [filter, setFilter] = useState("all");
  const selected = useMemo(() => PANELS.find((panel) => panel.id === active) ?? PANELS[0], [active]);
  const events = filter === "all" ? EVENTS : EVENTS.filter((event) => event.severity === filter);

  return (
    <main className="shield-lab" dir="rtl">
      <header className="shield-lab-head">
        <div>
          <p className="shield-lab-kicker">BARKOUL • SHIELD X • LAB</p>
          <h1>مركز اختبار الحماية</h1>
          <p>بيئة تجريبية منفصلة — لا اتصال ببيانات الإنتاج</p>
        </div>
        <span className="shield-lab-badge">مختبر معزول</span>
      </header>

      <div className="shield-lab-warning" role="status">
        <strong>MOCK DATA — بيانات وهمية فقط</strong>
        <span>هذه الشاشة لا ترصد هجمات حقيقية ولا تتصل بقاعدة الإنتاج. لا تعتمد على إخفاء الرابط كوسيلة حماية.</span>
      </div>

      <section className="shield-lab-grid" aria-label="أنظمة الحماية التجريبية">
        {PANELS.map((panel) => (
          <button key={panel.id} type="button" className={active === panel.id ? "shield-lab-card is-active" : "shield-lab-card"} onClick={() => setActive(panel.id)}>
            <span className="shield-lab-card-top"><b>{panel.title}</b><small>{panel.status}</small></span>
            <strong className="shield-lab-metric">{panel.metric}</strong>
            <span className="shield-lab-detail">{panel.detail}</span>
          </button>
        ))}
      </section>

      <section className="shield-lab-detail-panel">
        <div>
          <p className="shield-lab-kicker">SELECTED MODULE</p>
          <h2>{selected.title}</h2>
          <p>{selected.subtitle}</p>
        </div>
        <span className="shield-lab-badge">MOCK DATA</span>
      </section>

      <section className="shield-lab-events">
        <div className="shield-lab-events-head">
          <div><h2>سجل الأحداث التجريبية</h2><p>الأحداث أدناه أمثلة مصطنعة لتجربة العرض فقط.</p></div>
          <label>التصفية
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">الكل</option>
              <option value="منخفض">منخفض</option>
              <option value="متوسط">متوسط</option>
              <option value="تنبيه">تنبيه</option>
            </select>
          </label>
        </div>
        <div className="shield-lab-event-list">
          {events.map((event) => <article key={event.time} className="shield-lab-event">
            <time>{event.time}</time><b>{event.kind}</b><span>{event.severity}</span><p>{event.message}</p>
          </article>)}
          {events.length === 0 && <p>لا توجد أحداث في هذا التصنيف.</p>}
        </div>
      </section>

      <footer className="shield-lab-foot">الانتقال إلى واجهة Barkoul الرئيسية لا يتم إلا بعد نجاح الاختبارات ومراجعة الصلاحيات.</footer>
    </main>
  );
}
