"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PROGRAMMES } from "@/lib/signup";
import { PasswordInput } from "./PasswordInput";
import { Select } from "./Select";
import styles from "./authForm.module.css";

const DEPARTMENTS = ["Environmental Science", "Computer Science", "Electrical Engineering", "Civil Engineering"];
const LEVELS = ["400 level", "500 level", "Year 1", "Year 2", "Year 3"];
const SESSIONS = ["2026/27", "2025/26"];

type Errors = Partial<Record<"name" | "matric" | "email" | "password" | "confirm" | "agree", string>>;

function FieldBox({
  id,
  label,
  help,
  error,
  wide,
  children,
}: {
  id: string;
  label: string;
  help?: string;
  error?: string;
  /** Spans both columns (University email, Programme). */
  wide?: boolean;
  children: ReactNode;
}) {
  const note = error ?? help;
  return (
    <div className={`${styles.field} ${wide ? styles.span2 : ""}`}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children}
      {note && (
        <p id={`${id}-note`} className={error ? styles.error : styles.help}>
          {note}
        </p>
      )}
    </div>
  );
}

/**
 * E2 Sign up / Student (desktop). Two-column grid, 20px between rows and
 * 16px between columns; 24px between the grid, checkbox, button and footer.
 * Values stay in place after a failed check.
 */
export function StudentSignUpForm() {
  const router = useRouter();
  const [programme, setProgramme] = useState("BSc");
  const [errors, setErrors] = useState<Errors>({});
  const prog = PROGRAMMES.find((p) => p.code === programme)!;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? "").trim();
    const next: Errors = {};
    if (!get("name")) next.name = "Enter your full name.";
    if (!get("matric")) next.matric = "Enter your matric number, as printed on your ID card.";
    if (!/^\S+@\S+\.\S+$/.test(get("email"))) next.email = "Enter your university email, like name@students.university.edu.ng.";
    if (String(d.get("password") ?? "").length < 8) next.password = "Use at least 8 characters.";
    else if (d.get("password") !== d.get("confirm")) next.confirm = "The two passwords do not match.";
    if (!d.get("agree")) next.agree = "Agree to the privacy notice to create your account.";
    setErrors(next);
    if (Object.keys(next).length === 0) router.push("/sign-in?created=1");
  }

  const inv = (k: keyof Errors) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": `${k}-note`,
  });

  return (
    <form className={styles.studentForm} onSubmit={onSubmit} noValidate>
      <div className={styles.fieldGrid}>
        <FieldBox id="name" label="Full name" error={errors.name}>
          <input id="name" name="name" className={styles.input} autoComplete="name" {...inv("name")} />
        </FieldBox>
        <FieldBox id="matric" label="Matric number" help="As printed on your ID card." error={errors.matric}>
          <input id="matric" name="matric" className={styles.input} {...inv("matric")} />
        </FieldBox>

        <FieldBox id="email" label="University email" help="We send your confirmation link here." error={errors.email} wide>
          <input id="email" name="email" type="email" className={styles.input} autoComplete="email" {...inv("email")} />
        </FieldBox>

        <FieldBox
          id="programme"
          label="Programme"
          help="Choose the degree your project, dissertation or thesis is for. It sets your stages, deadlines and who reviews your work."
          wide
        >
          <div className={styles.programmeBlock}>
            <Select
              id="programme"
              name="programme"
              chevron="down"
              value={programme}
              onChange={(e) => setProgramme(e.target.value)}
              aria-describedby="programme-note"
              display={
                <>
                  <b>{prog.code}</b>
                  {prog.name}
                </>
              }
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
        </FieldBox>

        <FieldBox id="department" label="Department">
          <Select id="department" name="department" chevron="down">
            {DEPARTMENTS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </FieldBox>
        <FieldBox id="level" label="Level or year" help="BSc: your level. Postgraduate: your year of study.">
          <Select id="level" name="level" chevron="down" aria-describedby="level-note">
            {LEVELS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </FieldBox>

        <FieldBox id="phone" label="Phone number for SMS alerts" help="Optional. Texts when your supervisor replies.">
          <input id="phone" name="phone" type="tel" className={styles.input} autoComplete="tel" aria-describedby="phone-note" />
        </FieldBox>
        <FieldBox id="session" label="Academic session">
          <Select id="session" name="session" chevron="down">
            {SESSIONS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </FieldBox>

        <FieldBox id="password" label="Password" help="At least 8 characters." error={errors.password}>
          <PasswordInput id="password" name="password" autoComplete="new-password" {...inv("password")} />
        </FieldBox>
        <FieldBox id="confirm" label="Confirm password" error={errors.confirm}>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" {...inv("confirm")} />
        </FieldBox>
      </div>

      <div className={styles.field}>
        <label className={`${styles.check} ${styles.inkCheck}`}>
          <input type="checkbox" name="agree" {...inv("agree")} />
          <span>
            I agree to the privacy notice. SPSEMS stores my details to run project supervision, under
            the Nigeria Data Protection Act 2023.
          </span>
        </label>
        {errors.agree && (
          <p id="agree-note" className={styles.error}>
            {errors.agree}
          </p>
        )}
      </div>

      <Button type="submit" block>
        Create student account
      </Button>

      <p className={styles.already}>
        Already have an account?{" "}
        <Link href="/sign-in" className={styles.link}>
          Sign in
        </Link>
      </p>
    </form>
  );
}
