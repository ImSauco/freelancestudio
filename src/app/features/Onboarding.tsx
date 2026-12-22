import { FormEvent, useState } from "react";
import type { Profile } from "../types";
import { ArrowRight, BriefcaseBusiness } from "lucide-react";
import { editableNumber } from "../format";
import { ImagePicker } from "../features/Profile";
import { usePlatform } from "../platform";
export function Onboarding({
  onFinish,
  onGoogle,
  googleBusy,
  googleConfigured,
}: {
  onFinish: (profile: Profile) => void;
  onGoogle: () => Promise<void>;
  googleBusy: boolean;
  googleConfigured: boolean;
}) {
  const [step, setStep] = useState(0);
  const {temporary} = usePlatform();
  const [form, setForm] = useState<Profile>({
    name: "",
    business: "",
    activity: "",
    hourlyRate: 45,
    monthlyGoal: 3000,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 0) setStep(1);
    else onFinish(form);
  };
  return (
    <div className="onboarding min-h-screen">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="grain" />
      <div className="onboarding-brand">
        <img src="./brand/freelio-logo.png" alt="Freelio — Trabaja por tu cuenta. No a ciegas." />
      </div>
      <main className="onboarding-card">
        <div className="step-count">
          0{step + 1} <span>/ 02</span>
        </div>
        {step === 0 ? (
          <>
            <p className="eyebrow">Tu estudio, bajo control</p>
            <h1>
              Trabaja por tu cuenta.
              <br />
              <em>No a ciegas.</em>
            </h1>
            <p className="intro">
              {temporary ? "Usa datos ficticios. El espacio original se mantiene intacto." :
                "Tiempo, dinero, clientes y foco en un único lugar. Tus datos se guardan solo en este dispositivo."}
            </p>
            <button className="primary-art" onClick={() => setStep(1)}>
              Crear mi espacio <ArrowRight size={18} />
            </button>
            {googleConfigured && (
              <button className="google-onboarding" disabled={googleBusy} onClick={() => void onGoogle()}>
                <span>G</span>
                {googleBusy ? "Conectando…" : "Ya tengo datos en Google Drive"}
              </button>
            )}
          </>
        ) : (
          <form onSubmit={submit}>
            <button type="button" className="back-link" onClick={() => setStep(0)}>
              ← Volver
            </button>
            <p className="eyebrow">Empecemos por ti</p>
            <h1 className="form-title">
              Dale identidad
              <br />a tu <em>espacio.</em>
            </h1>
            <div className="image-pickers">
              <ImagePicker
                label="Tu foto"
                value={form.avatar}
                fallback={form.name?.[0] || "T"}
                onChange={(avatar) => setForm({ ...form, avatar })}
              />
              <ImagePicker
                label="Logo de empresa"
                value={form.logo}
                fallback={<BriefcaseBusiness />}
                onChange={(logo) => setForm({ ...form, logo })}
              />
            </div>
            <div className="form-grid">
              <label>
                Tu nombre
                <input
                  autoFocus
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Marina Ruiz"
                />
              </label>
              <label>
                Marca o negocio
                <input
                  required
                  value={form.business}
                  onChange={(e) => setForm({ ...form, business: e.target.value })}
                  placeholder="Estudio Marina"
                />
              </label>
              <label className="wide">
                A qué te dedicas
                <input
                  required
                  value={form.activity}
                  onChange={(e) => setForm({ ...form, activity: e.target.value })}
                  placeholder="Diseño, desarrollo, consultoría..."
                />
              </label>
              <label>
                Tarifa orientativa (€/h)
                <input
                  type="number"
                  min="1"
                  required
                  value={editableNumber(form.hourlyRate)}
                  onChange={(e) => setForm({ ...form, hourlyRate: +e.target.value })}
                />
              </label>
              <label>
                Objetivo mensual (€)
                <input
                  type="number"
                  min="1"
                  required
                  value={editableNumber(form.monthlyGoal)}
                  onChange={(e) => setForm({ ...form, monthlyGoal: +e.target.value })}
                />
              </label>
            </div>
            <button className="primary-art" type="submit">
              Entrar a mi dashboard <ArrowRight size={18} />
            </button>
            <p className="local-note">
              <span /> {temporary ? "Prueba temporal · Sin guardado" : "Guardado local · sin registro · privado"}
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
