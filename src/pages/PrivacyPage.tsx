import { APP_CONFIG } from '../lib/config';

export function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-6 sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FF7939]">
        Legal
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F5F2]">Privacy Policy</h1>
      <p className="mt-1 text-xs text-[#929292]">Last updated: December 23, 2026</p>

      <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#E2E2DD]">
        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">1. Information we collect</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            When you create a Krikbuzz Live account, we collect your name, email address, and a securely hashed password handled by the backend authentication service. When you participate in matches, we store your over predictions, prediction scores, and fan chat messages associated with your account.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">2. Local browser storage and offline cache</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            To keep scorecards readable during brief network drops and support offline viewing, the web client stores your session token, basic user profile, notification preference, and the most recent match deliveries in your browser&apos;s local storage. Clearing your browser site data removes this cache immediately.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">3. Fan chat moderation and Q&amp;A</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            Messages sent to fan chat may be checked automatically to prevent abuse and spam. Questions submitted to Match Stats Q&amp;A are processed against stored ball-by-ball match records to produce grounded answers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">4. Voice input and notifications</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            If you choose to enable wicket alerts, the browser displays desktop or mobile notifications only while permission is granted. Voice input uses your browser&apos;s built-in speech recognition API only after you tap the microphone button.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">5. Data retention and contact</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            You may request deletion of your account data or ask privacy questions by contacting{' '}
            <a
              href={`mailto:${APP_CONFIG.supportEmail}`}
              className="font-medium text-[#FF7939] hover:underline"
            >
              {APP_CONFIG.supportEmail}
            </a>
            .
          </p>
        </section>
      </div>
    </article>
  );
}
