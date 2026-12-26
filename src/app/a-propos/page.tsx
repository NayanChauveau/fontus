import type { Metadata } from "next";
import Link from "next/link";
import { EditorialPage } from "@/components/EditorialPage";
import { ObfuscatedEmail } from "@/components/ObfuscatedEmail";
import { HomeCta } from "@/components/HomeCta";
import {
  ABOUT_PATH,
  FAQ_PATH,
  GLOSSARY_PATH,
  HOW_TO_READ_PATH,
} from "@/presentation/editorial/paths";
import { PRESS_KIT_FILES } from "@/presentation/editorial/pressKit";
import { requestMessages } from "@/presentation/i18n/requestLocale";
import {
  CONTACT_EMAIL_DOMAIN,
  CONTACT_EMAIL_USER,
  HUBEAU_URL,
  SOURCE_CODE_URL,
} from "@/presentation/site";

const HEADING = "text-lg font-semibold text-zinc-950 dark:text-zinc-50";
const SUBHEADING = "mt-4 font-medium text-zinc-950 dark:text-zinc-50";
const LINK =
  "font-medium text-emerald-800 underline underline-offset-2 dark:text-emerald-300";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await requestMessages();
  return {
    title: messages.pages.about.title,
    description: messages.pages.about.description,
    alternates: { canonical: ABOUT_PATH },
  };
}

export default async function AboutPage() {
  const messages = await requestMessages();
  const copy = messages.pages.about;
  return (
    <EditorialPage
      messages={messages}
      title={copy.title}
      crumb={messages.nav.about}
    >
      <section>
        <h2 className={HEADING}>{copy.summaryTitle}</h2>
        <p className="mt-2">
          {copy.summary1} {copy.summary2} {copy.summary3}
        </p>
      </section>
      <section>
        <h2 className={HEADING}>{messages.home.guide.limitsTitle}</h2>
        <p className="mt-2">{messages.analyses.disclaimer}</p>
      </section>
      <section>
        <h2 className={HEADING}>{copy.whoTitle}</h2>
        <p className="mt-2">{copy.whoBody}</p>
      </section>
      <section>
        <h2 className={HEADING}>{copy.contactTitle}</h2>
        <p className="mt-2">
          {copy.contactBody}{" "}
          <ObfuscatedEmail
            user={CONTACT_EMAIL_USER}
            domain={CONTACT_EMAIL_DOMAIN}
            atLabel={copy.emailAt}
            className={LINK}
          />
          .
        </p>
      </section>
      <section>
        <h2 className={HEADING}>{copy.methodTitle}</h2>
        <p className="mt-2">{copy.methodIntro}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <Link href={HOW_TO_READ_PATH} className={LINK}>
              {messages.nav.howToRead}
            </Link>
          </li>
          <li>
            <Link href={GLOSSARY_PATH} className={LINK}>
              {messages.nav.glossary}
            </Link>
          </li>
          <li>
            <Link href={FAQ_PATH} className={LINK}>
              {messages.nav.faq}
            </Link>
          </li>
          <li>
            <a
              href={HUBEAU_URL}
              className={LINK}
              rel="noopener noreferrer"
              target="_blank"
            >
              {copy.sourceLink}
            </a>
          </li>
        </ul>
      </section>
      <section>
        <h2 className={HEADING}>{copy.codeTitle}</h2>
        <p className="mt-2">
          {copy.codeBody}{" "}
          <a
            href={SOURCE_CODE_URL}
            className={`${LINK} break-all`}
            rel="noopener noreferrer"
            target="_blank"
          >
            {SOURCE_CODE_URL.replace("https://", "")}
          </a>
        </p>
      </section>
      <section>
        <h2 className={HEADING}>{copy.kitTitle}</h2>
        <h3 className={SUBHEADING}>
          {copy.pitchLabel}
        </h3>
        <blockquote className="mt-2 border-l-2 border-emerald-700 pl-3 dark:border-emerald-400">
          {copy.pitch}
        </blockquote>
        <h3 className={SUBHEADING}>{copy.methodLabel}</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>{copy.method1}</li>
          <li>{copy.method2}</li>
          <li>{copy.method3}</li>
          <li>{copy.method4}</li>
          <li>{copy.method5}</li>
        </ol>
        <h3 className={SUBHEADING}>{copy.filesLabel}</h3>
        <p className="mt-2">{copy.filesNote}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {PRESS_KIT_FILES.map((file) => (
            <li key={file.key}>
              <a href={file.href} download className={LINK}>
                {copy.files[file.key]}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <HomeCta label={messages.pages.cta} />
    </EditorialPage>
  );
}
