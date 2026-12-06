"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type CSSProperties, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  SAMPLE_CREST,
  SAMPLE_INSTITUTION,
  SAMPLE_PHOTOS,
  SETUP_COLOURS,
  SETUP_DONE_STORY,
  SETUP_STEPS,
  SETUP_STEP_COUNT,
  SETUP_STORY,
  type ColourKey,
} from "@/lib/setup";
import { AuthShell, StoryList } from "./AuthShell";
import { CrestStep, type Colours, type Crest } from "./CrestStep";
import { PhotosStep, type Photo } from "./PhotosStep";
import { FieldControl, validate } from "./SignUpFlow";
import styles from "./authForm.module.css";
import roles from "./roles.module.css";
import setup from "./setup.module.css";

type Values = Record<string, string>;

function initialValues(): Values {
  const v: Values = {};
  for (const step of SETUP_STEPS)
    for (const f of step.fields ?? []) if (f.options) v[f.name] = f.initial ?? f.options[0];
  return v;
}

const initialColours = () => Object.fromEntries(SETUP_COLOURS.map((c) => [c.key, c.hex])) as Colours;

/** Reads the review-link parameters: ?step=1–3 opens a step, 4 the done screen; &edit=button opens O2b. */
export function SetupFromUrl() {
  const params = useSearchParams();
  const step = Math.min(Math.max(Number(params.get("step") ?? 1) || 1, 1), SETUP_STEP_COUNT + 1) - 1;
  const edit = SETUP_COLOURS.find((c) => c.key === params.get("edit"))?.key;
  return <SetupFlow key={`${step}-${edit}`} startStep={step} edit={edit} />;
}

/** O1–O4: institution setup, three steps, then "set up" with the new colours. */
export function SetupFlow({ startStep = 0, edit }: { startStep?: number; edit?: ColourKey }) {
  const [step, setStep] = useState(Math.min(startStep, SETUP_STEPS.length - 1));
  const [done, setDone] = useState(startStep >= SETUP_STEPS.length);
  const [values, setValues] = useState<Values>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [crest, setCrest] = useState<Crest>(SAMPLE_CREST);
  const [colours, setColours] = useState<Colours>(initialColours);
  const [photos, setPhotos] = useState<Photo[]>(SAMPLE_PHOTOS);
  const [agreed, setAgreed] = useState(false);
  const current = SETUP_STEPS[step];
  const last = step === SETUP_STEPS.length - 1;
  const set = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }));

  const name = values.institution?.trim() || SAMPLE_INSTITUTION.name;
  const short = values.short?.trim() || SAMPLE_INSTITUTION.short;

  function go(to: number) {
    setErrors({});
    setDone(false);
    setStep(to);
    window.scrollTo({ top: 0 });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = validate(current.fields ?? [], values, false, true);
    if (last && !agreed) next.permission = "Confirm you can use these pictures to finish setup.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (last) {
      setDone(true);
      window.scrollTo({ top: 0 });
    } else go(step + 1);
  }

  if (done) {
    return (
      <AuthShell
        wide
        plainOnPhone
        art="foot"
        colours={{ panel: colours.panel, accent: colours.button }}
        headline={SETUP_DONE_STORY.headline}
        intro={SETUP_DONE_STORY.intro}
        aside={
          <div className={setup.institution}>
            <span className={setup.crestTile}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
              <img src={crest.src} alt="" />
            </span>
            <span className={setup.institutionText}>
              {name}
              <small>
                {values.domain?.trim() || SAMPLE_INSTITUTION.domain} · {values.state || SAMPLE_INSTITUTION.state}
              </small>
            </span>
          </div>
        }
      >
        <div className={setup.done} style={{ "--panel": colours.panel, "--button": colours.button } as CSSProperties}>
          <span className={setup.doneBadge}>
            <Icon name="check" size={60} />
          </span>
          <h1 className={setup.doneTitle}>{short} is set up</h1>
          <p className={setup.doneText}>
            Staff and students now see your crest, colours and photos when they sign in. You can change any of them in
            Settings.
          </p>
          {/* OM4: the institution card sits under the text on phones (desktop shows it in the dark panel) */}
          <div className={setup.doneCard}>
            <span className={setup.crestTile}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local or uploaded file */}
              <img src={crest.src} alt="" />
            </span>
            <span className={setup.institutionText}>
              {name}
              <small>
                {values.domain?.trim() || SAMPLE_INSTITUTION.domain} · {values.state || SAMPLE_INSTITUTION.state}
              </small>
            </span>
          </div>
          <div className={setup.doneFoot}>
            <p className={setup.doneNote}>
              Next: create invitation codes for your project office and coordinators in Settings.
            </p>
            <div className={setup.doneButtons}>
              <Link href="/sign-in">Go to sign in</Link>
              <button type="button" onClick={() => go(0)}>
                Change something
              </button>
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      wide
      plainOnPhone
      art="foot"
      headline={SETUP_STORY.headline}
      intro={SETUP_STORY.intro}
      aside={<StoryList title="What happens next" items={SETUP_STORY.next} />}
    >
      <div className={`${styles.form} ${styles.signupForm}`}>
        {/* Phone (OM): back arrow and "Set up your institution" */}
        <div className={`${styles.phoneHeader} ${styles.phoneOnly}`}>
          {step > 0 ? (
            <button type="button" className={styles.iconButton} onClick={() => go(step - 1)} aria-label="Back">
              <Icon name="back" size={22} />
            </button>
          ) : (
            <Link href="/sign-in" className={styles.iconButton} aria-label="Back to sign in">
              <Icon name="back" size={22} />
            </Link>
          )}
          <span>Set up your institution</span>
        </div>

        {/* Desktop (O): Back from step 2, then the page heading */}
        {step > 0 && (
          <div className={`${styles.desktopOnly} ${setup.backRow}`}>
            <button type="button" className={roles.back} onClick={() => go(step - 1)}>
              <Icon name="back" size={16} />
              Back
            </button>
          </div>
        )}
        <header className={`${styles.heading} ${styles.desktopOnly}`}>
          <h1 className={styles.title}>Set up your institution</h1>
          <p className={styles.subtitle}>About 5 minutes. You can change any of this later in Settings.</p>
        </header>

        <form className={`${styles.fields} ${styles.wizard}`} onSubmit={onSubmit} noValidate>
          <div
            className={styles.progress}
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={SETUP_STEP_COUNT}
            aria-valuenow={step + 1}
            aria-label={`Step ${step + 1} of ${SETUP_STEP_COUNT}`}
          >
            <span style={{ width: `${((step + 1) / SETUP_STEP_COUNT) * 100}%` }} />
          </div>

          <header className={styles.stepHeading}>
            <p className={styles.stepLabel}>
              Step {step + 1} of {SETUP_STEP_COUNT}
            </p>
            <h2 className={styles.stepTitle}>{current.title}</h2>
            {current.phoneIntro ? (
              <>
                <p className={`${styles.subtitle} ${styles.desktopOnly}`}>{current.intro}</p>
                <p className={`${styles.subtitle} ${styles.phoneOnly}`}>{current.phoneIntro}</p>
              </>
            ) : (
              <p className={styles.subtitle}>{current.intro}</p>
            )}
          </header>

          <div className={styles.stepFields}>
            {step === 0 && (
              // Named areas: desktop pairs Short name + Type and State + Website (O1);
              // phones give Short name its own row and pair Type + State (OM1).
              <div className={setup.aboutGrid}>
                {(current.fields ?? []).map((f) => (
                  <div key={f.name} style={{ gridArea: f.name }}>
                    <FieldControl field={f} values={values} errors={errors} set={set} />
                  </div>
                ))}
              </div>
            )}
            {step === 1 && (
              <CrestStep
                crest={crest}
                setCrest={setCrest}
                colours={colours}
                setColours={setColours}
                shortName={short}
                name={name}
                initialEdit={edit}
              />
            )}
            {step === 2 && (
              <PhotosStep
                crest={crest.src}
                name={name}
                panel={colours.panel}
                photos={photos}
                setPhotos={setPhotos}
                agreed={agreed}
                setAgreed={setAgreed}
                error={errors.permission}
              />
            )}
          </div>

          <div className={styles.actions}>
            <button type="submit" className={styles.primaryLg}>
              {last ? "Finish setup" : "Continue"}
            </button>
          </div>
        </form>
      </div>
    </AuthShell>
  );
}
