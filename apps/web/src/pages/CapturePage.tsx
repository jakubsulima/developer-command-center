import { t } from "../i18n/language";
import { ArrowLeft, Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import { CommandBrand } from "../components/CommandBrand";
import { QuickCapture } from "../components/QuickCapture";
import { useState } from "react";

export function CapturePage() {
  const [saving, setSaving] = useState(false);
  return <main className="capture-page" aria-busy={saving} onClickCapture={(event) => { if (saving && event.target instanceof Element && event.target.closest("a")) { event.preventDefault(); event.stopPropagation(); } }}>
    <header><Link className="capture-back" to="/"><CommandBrand /></Link><Link to="/inbox"><Inbox />{t("Skrzynka")}</Link></header>
    <section className="capture-workspace" aria-labelledby="capture-title">
      <div className="capture-heading"><h1 id="capture-title">{t("Szybki zapis")}</h1></div>
      <QuickCapture onSavingChange={setSaving} />
    </section>
    <Link className="capture-setup-link" to="/"><ArrowLeft aria-hidden="true" /><span>{t("Wróć do Startu")}</span></Link>
  </main>;
}
