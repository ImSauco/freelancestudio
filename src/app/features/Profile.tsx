import { Modal } from "../SharedUI";
import { useState } from "react";
import type { Profile } from "../types";
import { BriefcaseBusiness } from "lucide-react";
import { usePlatform } from "../platform";
export function ImagePicker({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value?: string;
  fallback: any;
  onChange: (v: string | undefined) => void;
}) {
  const { compressImage } = usePlatform();

  const load = async (file?: File) => {
    if (!file) return;
    try {
      onChange(await compressImage(file));
    } catch {
      alert("No se ha podido procesar la imagen");
    }
  };
  return (
    <div className="image-picker">
      <div className="image-preview">{value ? <img src={value} alt={label} /> : <span>{fallback}</span>}</div>
      <div>
        <b>{label}</b>
        <label>
          Elegir imagen
          <input
            aria-label={"Elegir imagen para " + label}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => load(e.target.files?.[0])}
          />
        </label>
        {value && (
          <button type="button" onClick={() => onChange(undefined)}>
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}

export function ProfileModal({
  profile,
  close,
  save,
}: {
  profile: Profile;
  close: () => void;
  save: (p: Profile) => void;
}) {
  const [p, setP] = useState(profile);
  return (
    <Modal title="Editar perfil" close={close}>
      <form
        className="modal-form profile-form"
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        <div className="image-pickers">
          <ImagePicker
            label="Tu foto"
            value={p.avatar}
            fallback={p.name[0]}
            onChange={(avatar) => setP({ ...p, avatar })}
          />
          <ImagePicker
            label="Logo"
            value={p.logo}
            fallback={<BriefcaseBusiness />}
            onChange={(logo) => setP({ ...p, logo })}
          />
        </div>
        <label>
          Nombre
          <input required value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </label>
        <label>
          Empresa
          <input required value={p.business} onChange={(e) => setP({ ...p, business: e.target.value })} />
        </label>
        <label>
          Actividad
          <input required value={p.activity} onChange={(e) => setP({ ...p, activity: e.target.value })} />
        </label>
        <label>
          NIF / CIF
          <input value={p.taxId || ""} onChange={(e) => setP({ ...p, taxId: e.target.value })} />
        </label>
        <label>
          Dirección fiscal
          <input value={p.address || ""} onChange={(e) => setP({ ...p, address: e.target.value })} />
        </label>
        <div className="profile-numbers">
          <label>
            Ciudad / CP
            <input value={p.city || ""} onChange={(e) => setP({ ...p, city: e.target.value })} />
          </label>
          <label>
            Teléfono
            <input value={p.phone || ""} onChange={(e) => setP({ ...p, phone: e.target.value })} />
          </label>
        </div>
        <div className="profile-numbers">
          <label>
            Tarifa (€/h)
            <input
              type="number"
              min="1"
              value={p.hourlyRate}
              onChange={(e) => setP({ ...p, hourlyRate: +e.target.value })}
            />
          </label>
          <label>
            Objetivo (€)
            <input
              type="number"
              min="1"
              value={p.monthlyGoal}
              onChange={(e) => setP({ ...p, monthlyGoal: +e.target.value })}
            />
          </label>
        </div>
        <button className="primary-art">Guardar perfil</button>
      </form>
    </Modal>
  );
}
