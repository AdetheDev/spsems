"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { SIGN_UP_ROLES } from "@/lib/accounts";
import { PROGRAMMES, SIGN_UP_FLOWS, type FieldDef, type SignUpRole } from "@/lib/signup";
import { PasswordInput } from "./PasswordInput";
import { Select } from "./Select";
import { StudentSignUpForm } from "./StudentSignUpForm";
import styles from "./authForm.module.css";
import roles from "./roles.module.css";

const PHONE_QUERY = "(max-width: 899px)";

type Values = Record<string, string>;

/** Shown on "Check your email" when it is opened directly with ?step=4. */
const SAMPLE_EMAIL: Record<SignUpRole, string> = {
  student: "kenechi.uche@students.university.edu.ng",
  supervisor: "adaeze.okoro@university.edu.ng",
  admin: "miriam.adebayo@university.edu.ng",
  coordinator: "tunde.bakare@university.edu.ng",
};

function initialValues(role: SignUpRole): Values {
  const v: Values = { programme: "BSc" };
  for (const step of SIGN_UP_FLOWS[role].steps)
    for (const f of step.fields) if (f.options) v[f.name] = f.options[0];
  return v;
}

export function validate(fields: FieldDef[], values: Values, needsAgree: boolean, agreed: boolean) {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.name] ?? "").trim();
    if (f.required && !v) errors[f.name] = `Enter your ${f.label.toLowerCase()}.`;
    else if (f.kind === "email" && v && !/^\S+@\S+\.\S+$/.test(v))
      errors[f.name] = "Enter your university email, like name@university.edu.ng.";
    else if (f.kind === "password" && f.min && (values[f.name] ?? "").length < f.min)
      errors[f.name] = `Use at least ${f.min} characters.`;
  }
  if (needsAgree && !agreed) errors.agree = "Agree to the privacy notice to create your account.";
  return errors;
}

/**
 * E2 / R2 / SU / AD / CO sign-up: three steps, then "Check your email".
 * The student's desktop sign-up is one long form (E2 Sign up / Student).
 */
export function SignUpFlow({ role }: { role: SignUpRole }) {
  const router = useRouter();
  const flow = SIGN_UP_FLOWS[role];
  // ?step=2 opens a later step directly (handy for review links); 4 = "Check your email".
  const startAt = Math.min(Math.max(Number(useSearchParams().get("step") ?? 1) || 1, 1), flow.steps.length + 1) - 1;
  const [step, setStep] = useState(Math.min(startAt, flow.steps.length - 1));
  const [done, setDone] = useState(startAt === flow.steps.length);
  const [values, setValues] = useState<Values>(() => initialValues(role));
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const current = flow.steps[step];
  const last = step === flow.steps.length - 1;
  const set = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }));

  function back() {
    setErrors({});
    if (step === 0) router.push(window.matchMedia(PHONE_QUERY).matches ? "/create-account" : "/sign-in");
    else setStep(step - 1);
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = validate(current.fields, values, !!current.agree, agreed);
    setErrors(next);
    if (Object.keys(next).length) return;
    if (last) setDone(true);
    else setStep(step + 1);
    window.scrollTo({ top: 0 });
  }

  if (done) return <CheckEmail email={values.email || SAMPLE_EMAIL[role]} text={flow.done} />;

  return (
    <div className={`${styles.form} ${styles.signupForm}`}>
      {/* Phone header (R2): back arrow and "Create account" */}
      <div className={`${styles.phoneHeader} ${styles.phoneOnly}`}>
        <button type="button" className={styles.iconButton} onClick={back} aria-label="Back">
          <Icon name="back" size={22} />
        </button>
        <span>Create account</span>
      </div>

      {/* Desktop header (E2) */}
      <div className={`${styles.desktopOnly} ${styles.form} ${styles.signupForm}`}>
        {step === 0 ? (
          <Link href="/sign-in" className={roles.back}>
            <Icon name="back" size={16} />
            Sign in
          </Link>
        ) : (
          <button type="button" className={roles.back} onClick={back}>
            <Icon name="back" size={16} />
            Back
          </button>
        )}
        <header className={styles.heading}>
          <h1 className={styles.title}>Create your account</h1>
          <p className={styles.subtitle}>
            {step === 0
              ? "Choose the role that matches your work on final-year projects."
              : `You are creating a ${flow.noun} account.`}
          </p>
        </header>
        {step === 0 && (
          <nav className={roles.tabs} aria-label="Account type">
            {SIGN_UP_ROLES.map((r) => (
              <Link
                key={r.role}
                href={`/create-account/${r.role}`}
                className={`${roles.tab} ${r.role === role ? roles.tabActive : ""}`}
                aria-current={r.role === role ? "page" : undefined}
              >
                {r.role === "supervisor" ? "Supervisor" : r.label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {/* Students: one long form on desktop (E2), the three-step wizard on phones (R2). */}
      {role === "student" && (
        <div className={styles.desktopOnly}>
          <StudentSignUpForm />
        </div>
      )}
        <form
          className={`${styles.fields} ${styles.wizard} ${role === "student" ? styles.phoneOnlyFlex : ""}`}
          onSubmit={onSubmit}
          noValidate
        >
          <div
            className={styles.progress}
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={flow.steps.length}
            aria-valuenow={step + 1}
            aria-label={`Step ${step + 1} of ${flow.steps.length}`}
          >
            <span style={{ width: `${((step + 1) / flow.steps.length) * 100}%` }} />
          </div>

          <header className={styles.stepHeading}>
            <p className={styles.stepLabel}>
              Step {step + 1} of {flow.steps.length}
            </p>
            <h2 className={styles.stepTitle}>{current.title}</h2>
            <p className={styles.subtitle}>{current.intro}</p>
          </header>

          {/* Fields, privacy checkbox and footnote sit together, 20px apart (E2 staff step 3, R2c) */}
          <div className={styles.stepFields}>
            <StepFields fields={current.fields} values={values} errors={errors} set={set} />

            {current.agree && (
              <div className={styles.field}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    aria-invalid={errors.agree ? true : undefined}
                    aria-describedby={errors.agree ? "agree-note" : undefined}
                  />
                  <span>I agree to the privacy notice (NDPA 2023)</span>
                </label>
                {errors.agree && (
                  <p id="agree-note" className={styles.error}>
                    {errors.agree}
                  </p>
                )}
              </div>
            )}

            {current.footnote && <p className={styles.help}>{current.footnote}</p>}
          </div>

          <div className={styles.actions}>
            <button type="submit" className={styles.primaryLg}>
              {last ? "Create account" : "Continue"}
            </button>
          </div>

          {step === 0 && (
            <p className={`${styles.already} ${styles.wizardAlready} ${styles.desktopOnly}`}>
              Already have an account?{" "}
              <Link href="/sign-in" className={styles.link}>
                Sign in
              </Link>
            </p>
          )}
        </form>
    </div>
  );
}

export function StepFields({
  fields,
  values,
  errors,
  set,
}: {
  fields: FieldDef[];
  values: Values;
  errors: Record<string, string>;
  set: (name: string, value: string) => void;
}) {
  const out = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if ((f.narrow || f.pair) && fields[i + 1]) {
      out.push(
        <div key={f.name} className={f.pair ? styles.pairRow : styles.titleRow}>
          <FieldControl field={f} values={values} errors={errors} set={set} />
          <FieldControl field={fields[i + 1]} values={values} errors={errors} set={set} />
        </div>,
      );
      i++;
    } else out.push(<FieldControl key={f.name} field={f} values={values} errors={errors} set={set} />);
  }
  return <>{out}</>;
}

export function FieldControl({
  field: f,
  values,
  errors,
  set,
}: {
  field: FieldDef;
  values: Values;
  errors: Record<string, string>;
  set: (name: string, value: string) => void;
}) {
  const id = `su-${f.name}`;
  const error = errors[f.name];
  const note = error ?? f.help;
  const aria = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": note ? `${id}-note` : undefined,
  } as const;
  const prog = PROGRAMMES.find((p) => p.code === values.programme) ?? PROGRAMMES[0];

  let control;
  if (f.name === "programme") {
    control = (
      <div className={styles.programmeBlock}>
        <Select
          id={id}
          chevron="down"
          value={values.programme}
          onChange={(e) => set("programme", e.target.value)}
          display={
            <>
              <b>{prog.code}</b>
              {prog.name}
            </>
          }
          {...aria}
        >
          {PROGRAMMES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
        <p className={styles.plainNote}>
          <Icon name="people" size={18} />
          {prog.postgraduate
            ? "Postgraduate projects get two supervisors. The project office assigns them after you sign up."
            : "Bachelor’s projects get one supervisor. The project office assigns them after you sign up."}
        </p>
      </div>
    );
  } else if (f.kind === "picker" || f.kind === "select") {
    control = (
      <Select id={id} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} {...aria}>
        {f.options?.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    );
  } else if (f.kind === "password") {
    control = (
      <PasswordInput id={id} value={values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} autoComplete={f.autoComplete} {...aria} />
    );
  } else {
    control = (
      <input
        id={id}
        type={f.kind}
        className={styles.input}
        value={values[f.name] ?? ""}
        onChange={(e) => set(f.name, e.target.value)}
        autoComplete={f.autoComplete}
        {...aria}
      />
    );
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {f.label}
      </label>
      {control}
      {note && (
        <p id={`${id}-note`} className={error ? styles.error : styles.help}>
          {note}
        </p>
      )}
    </div>
  );
}

/** R2d / E2 step 4: confirmation link sent. */
function CheckEmail({ email, text }: { email: string; text: string }) {
  const spam = "Nothing after 5 minutes? Check your spam folder.";
  return (
    <div className={styles.checkEmail}>
      <div className={styles.checkEmailBody}>
        <span className={styles.mailIcon}>
          <Icon name="mail" size={48} />
        </span>
        <h1 className={styles.checkTitle}>Check your email</h1>
        <p className={styles.checkText}>
          We sent a link to {email}. {text}
        </p>
      </div>
      <div className={styles.checkActions}>
        <p className={`${styles.spamNote} ${styles.phoneOnly}`}>{spam}</p>
        <a href="mailto:" className={styles.primaryLg}>
          Open email app
        </a>
        <Link href="/sign-in" className={styles.textButton}>
          Back to sign in
        </Link>
        <p className={`${styles.spamNote} ${styles.desktopOnly}`}>{spam}</p>
      </div>
    </div>
  );
}
