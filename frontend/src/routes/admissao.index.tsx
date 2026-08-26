import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import {
  createAdmission,
  getAdmissionAccess,
  type AdmissionAccess,
} from "@/lib/admissions-api";

const searchSchema = z.object({
  reference: z.string().trim().min(4).max(40).optional(),
});

export const Route = createFileRoute("/admissao/")({
  validateSearch: (s: Record<string, unknown>) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Admissão Executiva — THE BOARD Big Players Forum 2026" },
      {
        name: "description",
        content:
          "Formulário de Admissão Executiva — validação de perfil para o THE BOARD, Maputo 2026.",
      },
      {
        property: "og:title",
        content: "Admissão Executiva — THE BOARD 2026",
      },
      {
        property: "og:description",
        content:
          "Validação executiva de perfil para participantes do THE BOARD Big Players Forum, Maputo 2026.",
      },
    ],
  }),
  component: AdmissaoPage,
  errorComponent: ({ error, reset }) => (
    <div className="min-h-screen flex items-center justify-center p-6 text-center bg-background text-foreground">
      <div>
        <p className="text-gold text-xs tracking-[0.3em] uppercase mb-3">
          Erro
        </p>
        <p className="text-muted-foreground mb-6">{error.message}</p>
        <button
          onClick={reset}
          className="px-6 py-3 border border-gold text-gold text-xs tracking-widest uppercase"
        >
          Tentar de novo
        </button>
      </div>
    </div>
  ),
  notFoundComponent: () => (
    <div className="p-10 text-center text-muted-foreground">
      Página não encontrada
    </div>
  ),
});

type FormState = {
  name: string;
  email: string;
  phone: string;
  company: string;
  experience: string;
  style: string;
  risk: string;
  seat: string;
  notes: string;
  declaration: boolean;
};

const experienceOptions = [
  "Menos de 2 anos",
  "2–5 anos",
  "5–10 anos",
  "Mais de 10 anos",
];

const styleOptions = [
  "Day Trading",
  "Swing Trading",
  "Position / Long-term",
  "Algorítmico / Quant",
  "Multi-estratégia",
  "Empresário / Investidor estratégico",
  "Institucional / Advisory",
];

const riskOptions = [
  "Conservador (< 1% por operação)",
  "Moderado (1–3% por operação)",
  "Agressivo (> 3% por operação)",
  "Gestão institucional / mandato",
  "Não aplicável / perfil não operacional",
];

const seatOptions = [
  "Early Investor",
  "Standard",
  "Premium",
  "VIP / Board Member",
  "Institucional / Family Office",
];

function AdmissaoPage() {
  const navigate = useNavigate();
  const { reference } = Route.useSearch();

  const [gateChecked, setGateChecked] = useState(false);
  const [access, setAccess] = useState<AdmissionAccess | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);

  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    phone: "",
    company: "",
    experience: "",
    style: "",
    risk: "",
    seat: "",
    notes: "",
    declaration: false,
  });

  const [errors, setErrors] =
    useState<Partial<Record<keyof FormState, string>>>({});

  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function validateAccess() {
      setGateChecked(false);
      setGateError(null);
      setAccess(null);

      if (!reference) {
        if (active) {
          setGateChecked(true);
        }
        return;
      }

      try {
        const result = await getAdmissionAccess(reference);

        if (!active) return;

        setAccess(result);
      } catch (error) {
        if (!active) return;

        setGateError(
          error instanceof Error
            ? error.message
            : "Não foi possível validar a reserva.",
        );
      } finally {
        if (active) {
          setGateChecked(true);
        }
      }
    }

    void validateAccess();

    return () => {
      active = false;
    };
  }, [reference]);

  function update<K extends keyof FormState>(
    key: K,
    value: FormState[K],
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: undefined,
    }));

    setSubmitError(null);
  }

  function validate(): boolean {
    const next: Partial<Record<keyof FormState, string>> = {};

    if (!form.name.trim()) {
      next.name = "Nome obrigatório";
    }

    if (!form.email.trim()) {
      next.email = "E-mail obrigatório";
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      next.email = "E-mail inválido";
    }

    if (!form.phone.trim()) {
      next.phone = "Telefone obrigatório";
    }

    if (!form.experience) {
      next.experience = "Selecione a sua experiência";
    }

    if (!form.style) {
      next.style = "Selecione um perfil operacional";
    }

    if (!form.risk) {
      next.risk = "Selecione a sua gestão de risco";
    }

    if (!form.seat) {
      next.seat = "Selecione a categoria de assento";
    }

    if (!form.declaration) {
      next.declaration = "Confirme a declaração final";
    }

    setErrors(next);

    return Object.keys(next).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!validate()) return;

    if (!reference) {
      setSubmitError(
        "É necessária uma referência de reserva válida para submeter a candidatura.",
      );
      return;
    }

    setLoading(true);
    setSubmitError(null);

    try {
      await createAdmission({
        reservationReference: reference,
        fullName: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        profileType: form.style,
        company: form.company.trim() || undefined,
        role: form.seat || undefined,
        investmentExperience: [
          form.experience,
          form.risk,
        ]
          .filter(Boolean)
          .join(" | "),
        motivation: form.notes.trim() || undefined,
      });

      await navigate({
        to: "/confirmacao/$reference",
        params: { reference },
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Não foi possível submeter a candidatura.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!gateChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground text-xs tracking-widest uppercase">
        A validar acesso…
      </div>
    );
  }

  if (!reference) {
    return <AccessGate variant="no-reference" />;
  }

  if (gateError) {
    return (
      <AccessError
        reference={reference}
        message={gateError}
      />
    );
  }

  if (!access) {
    return (
      <AccessError
        reference={reference}
        message="Não foi possível validar o acesso à admissão."
      />
    );
  }

  if (
    access.existingAdmission ||
    access.admissionStatus === "admission_under_review"
  ) {
    return (
      <AlreadySubmitted
        reference={reference}
        admissionReference={access.existingAdmission?.reference}
        admissionStatus={access.admissionStatus}
      />
    );
  }

  if (!access.admissionAvailable) {
    return (
      <AccessGate
        variant="pending-payment"
        reference={reference}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <header className="fixed top-0 inset-x-0 z-50 backdrop-blur-md bg-background/70 border-b border-border/40">
        <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="font-display text-lg tracking-[0.25em] text-foreground"
          >
            THE <span className="text-gold">BOARD</span>
          </Link>

          <Link
            to="/"
            className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground hover:text-gold transition"
          >
            ← Voltar
          </Link>
        </nav>
      </header>

      <section className="relative pt-32 pb-24">
        <div className="absolute inset-0 bg-gradient-dark opacity-80 pointer-events-none" />

        <div className="relative max-w-3xl mx-auto px-6">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-1.5 border border-gold/60 text-gold text-[10px] tracking-[0.35em] uppercase">
              Admissão Executiva
            </span>

            <h1 className="font-display text-4xl md:text-6xl mt-8 leading-tight">
              Perfil para a{" "}
              <span className="text-gradient-gold">
                mesa certa
              </span>
            </h1>

            <p className="mt-6 text-sm md:text-base text-muted-foreground tracking-wide max-w-xl mx-auto">
              Complete os dados de perfil para a comissão
              enquadrar a sua participação, categoria e
              experiência no THE BOARD.
            </p>

            <div className="mx-auto mt-8 max-w-xs hairline-gold" />
          </div>

          <div className="border border-gold/40 bg-gold/5 p-5 md:p-6 mb-8 text-center">
            <p className="text-[10px] tracking-[0.3em] uppercase text-gold mb-2">
              Reserva confirmada
            </p>

            <p className="font-display text-xl tracking-widest break-all">
              {reference}
            </p>

            <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
              Reserva confirmada. A sua participação está pronta para
              avançar para a etapa de Admissão Executiva.
              A candidatura ficará associada permanentemente
              a esta referência.
            </p>
          </div>

          <div className="border border-gold/30 bg-card/40 backdrop-blur-sm p-6 md:p-8 mb-10">
            <p className="text-[10px] tracking-[0.3em] uppercase text-gold mb-3">
              Privacidade & curadoria
            </p>

            <p className="text-sm text-muted-foreground leading-relaxed">
              Os dados fornecidos destinam-se exclusivamente
              à validação de perfil pela comissão de curadoria
              do evento. O THE BOARD não partilha dados de
              perfil, performance ou estratégia com terceiros
              sem autorização.
            </p>
          </div>

          <form
            onSubmit={onSubmit}
            noValidate
            className="bg-gradient-to-b from-card/60 to-background/80 border border-border/60 p-6 md:p-10 space-y-8"
          >
            <Section title="01 — Identificação">
              <Field
                label="Nome completo *"
                error={errors.name}
              >
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) =>
                    update("name", e.target.value)
                  }
                  className={inputCls}
                  autoComplete="name"
                />
              </Field>

              <div className="grid md:grid-cols-2 gap-6">
                <Field
                  label="E-mail *"
                  error={errors.email}
                >
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      update("email", e.target.value)
                    }
                    className={inputCls}
                    autoComplete="email"
                  />
                </Field>

                <Field
                  label="Telefone *"
                  error={errors.phone}
                >
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) =>
                      update("phone", e.target.value)
                    }
                    className={inputCls}
                    autoComplete="tel"
                  />
                </Field>
              </div>

              <Field label="Empresa / Instituição (opcional)">
                <input
                  type="text"
                  value={form.company}
                  onChange={(e) =>
                    update("company", e.target.value)
                  }
                  className={inputCls}
                />
              </Field>
            </Section>

            <Section title="02 — Perfil executivo e operacional">
              <Field
                label="Experiência em mercados ou negócios *"
                error={errors.experience}
              >
                <Select
                  value={form.experience}
                  onChange={(value) =>
                    update("experience", value)
                  }
                  options={experienceOptions}
                />
              </Field>

              <Field
                label="Perfil predominante *"
                error={errors.style}
              >
                <Select
                  value={form.style}
                  onChange={(value) =>
                    update("style", value)
                  }
                  options={styleOptions}
                />
              </Field>

              <Field
                label="Gestão de risco *"
                error={errors.risk}
              >
                <Select
                  value={form.risk}
                  onChange={(value) =>
                    update("risk", value)
                  }
                  options={riskOptions}
                />
              </Field>
            </Section>

            <Section title="03 — Enquadramento na sala">
              <Field
                label="Categoria de assento *"
                error={errors.seat}
              >
                <Select
                  value={form.seat}
                  onChange={(value) =>
                    update("seat", value)
                  }
                  options={seatOptions}
                />
              </Field>

              <Field label="Observações estratégicas (opcional)">
                <textarea
                  rows={4}
                  value={form.notes}
                  onChange={(e) =>
                    update("notes", e.target.value)
                  }
                  className={`${inputCls} resize-none`}
                  placeholder="Objetivos de networking, perfil institucional, interesses de investimento ou observações relevantes."
                />
              </Field>
            </Section>

            <div className="border-t border-border/60 pt-6">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.declaration}
                  onChange={(e) =>
                    update(
                      "declaration",
                      e.target.checked,
                    )
                  }
                  className="mt-1 accent-[color:var(--color-gold,#c9a449)]"
                />

                <span className="text-sm text-muted-foreground leading-relaxed">
                  Declaro que as informações prestadas são
                  verdadeiras e autorizo a comissão de
                  curadoria do THE BOARD a avaliar o meu
                  perfil para efeitos de admissão. *
                </span>
              </label>

              {errors.declaration && (
                <p className="mt-2 text-xs text-destructive">
                  {errors.declaration}
                </p>
              )}
            </div>

            {submitError && (
              <div className="border border-destructive/60 bg-destructive/10 px-4 py-3">
                <p className="text-sm text-destructive">
                  {submitError}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-4 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-8 py-4 bg-gradient-gold text-primary-foreground font-medium tracking-widest text-xs uppercase shadow-gold hover:opacity-90 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading
                  ? "Submetendo candidatura…"
                  : "Submeter Candidatura Executiva"}
              </button>

              <Link
                to="/"
                className="px-8 py-4 border border-gold/40 text-gold text-center text-xs tracking-widest uppercase hover:bg-gold/10 transition"
              >
                Cancelar
              </Link>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}

const inputCls =
  "w-full bg-background/60 border border-border/60 focus:border-gold focus:outline-none px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/60 transition";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <p className="text-[10px] tracking-[0.4em] uppercase text-gold">
        {title}
      </p>

      <div className="space-y-5">{children}</div>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-[11px] tracking-[0.2em] uppercase text-muted-foreground mb-2">
        {label}
      </label>

      {children}

      {error && (
        <p className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputCls} appearance-none cursor-pointer`}
    >
      <option value="">— Selecionar —</option>

      {options.map((option) => (
        <option
          key={option}
          value={option}
          className="bg-background text-foreground"
        >
          {option}
        </option>
      ))}
    </select>
  );
}

function AccessGate({
  variant,
  reference,
}: {
  variant: "no-reference" | "pending-payment";
  reference?: string;
}) {
  const isPending = variant === "pending-payment";

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <header className="fixed top-0 inset-x-0 z-50 backdrop-blur-md bg-background/70 border-b border-border/40">
        <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="font-display text-lg tracking-[0.25em] text-foreground"
          >
            THE <span className="text-gold">BOARD</span>
          </Link>

          <Link
            to="/"
            className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground hover:text-gold transition"
          >
            ← Voltar
          </Link>
        </nav>
      </header>

      <section className="relative min-h-screen flex items-center pt-24 pb-20">
        <div className="absolute inset-0 bg-gradient-dark opacity-80 pointer-events-none" />

        <div className="relative max-w-xl mx-auto px-6 text-center">
          <span className="inline-block px-4 py-1.5 border border-gold/60 text-gold text-[10px] tracking-[0.35em] uppercase">
            {isPending
              ? "Pagamento em validação"
              : "Acesso restrito"}
          </span>

          <h1 className="font-display text-3xl md:text-5xl mt-8 leading-tight">
            {isPending ? (
              <>
                Aguardando{" "}
                <span className="text-gradient-gold">
                  confirmação
                </span>
              </>
            ) : (
              <>
                Reserva necessária para{" "}
                <span className="text-gradient-gold">
                  continuar
                </span>
              </>
            )}
          </h1>

          <div className="mx-auto mt-8 max-w-[80px] hairline-gold" />

          <p className="mt-8 text-sm md:text-base text-muted-foreground leading-relaxed">
            {isPending
              ? "O Formulário de Admissão Executiva será liberado assim que a validação do pagamento associado à sua reserva estiver concluída."
              : "O Formulário de Admissão Executiva é liberado após a criação da reserva e validação do pagamento."}
          </p>

          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            {isPending && reference ? (
              <Link
                to="/confirmacao/$reference"
                params={{ reference }}
                className="px-8 py-4 bg-gradient-gold text-primary-foreground font-medium tracking-widest text-xs uppercase shadow-gold hover:opacity-90 transition"
              >
                Ver estado da reserva
              </Link>
            ) : (
              <Link
                to="/comprar"
                search={{
                  ticket: "early-investors" as const,
                }}
                className="px-8 py-4 bg-gradient-gold text-primary-foreground font-medium tracking-widest text-xs uppercase shadow-gold hover:opacity-90 transition"
              >
                Criar Reserva
              </Link>
            )}

            <Link
              to="/"
              className="px-8 py-4 border border-gold/40 text-gold text-xs tracking-widest uppercase hover:bg-gold/10 transition"
            >
              Voltar ao início
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function AccessError({
  reference,
  message,
}: {
  reference: string;
  message: string;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-6">
      <div className="max-w-xl text-center">
        <p className="text-[10px] tracking-[0.35em] uppercase text-gold">
          Validação de acesso
        </p>

        <h1 className="font-display text-3xl md:text-5xl mt-6">
          Não foi possível validar a reserva
        </h1>

        <p className="mt-6 text-sm text-muted-foreground leading-relaxed">
          {message}
        </p>

        <p className="mt-4 text-xs text-muted-foreground break-all">
          Referência: {reference}
        </p>

        <Link
          to="/confirmacao/$reference"
          params={{ reference }}
          className="inline-block mt-8 px-8 py-4 border border-gold text-gold text-xs tracking-widest uppercase hover:bg-gold/10 transition"
        >
          Ver reserva
        </Link>
      </div>
    </div>
  );
}

function AlreadySubmitted({
  reference,
  admissionReference,
  admissionStatus,
}: {
  reference: string;
  admissionReference?: string;
  admissionStatus: string;
}) {
  const approved = admissionStatus === "admission_approved";
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-6">
      <div className="max-w-xl text-center">
        <p className="text-[10px] tracking-[0.35em] uppercase text-gold">
          Admissão Executiva
        </p>

        <h1 className="font-display text-3xl md:text-5xl mt-6">
          {approved ? "Admissão aprovada" : "Candidatura recebida"}
        </h1>

        <p className="mt-6 text-sm text-muted-foreground leading-relaxed">
          {approved
            ? "A sua admissão foi aprovada. A organização continuará o contacto operacional pelo canal previsto."
            : "A sua candidatura foi recebida e encontra-se em análise. Pode fechar esta página; não precisa mantê-la aberta."
          }
        </p>

        {admissionReference && (
          <p className="mt-4 text-xs text-gold tracking-widest break-all">
            {admissionReference}
          </p>
        )}

        <Link
          to="/confirmacao/$reference"
          params={{ reference }}
          className="inline-block mt-8 px-8 py-4 border border-gold text-gold text-xs tracking-widest uppercase hover:bg-gold/10 transition"
        >
          Ver reserva
        </Link>
      </div>
    </div>
  );
}
