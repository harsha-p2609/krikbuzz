import { APP_CONFIG } from '../lib/config';

export function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-xl border border-[#E2E5E0] bg-white p-6 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight text-[#111815]">Privacy Policy</h1>
      <p className="mt-1 text-xs text-[#6B746F]">Last updated: December 23, 2026</p>

      <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#1F2723]">
        <section>
          <h2 className="text-base font-semibold text-[#111815]">1. Information we collect</h2>
          <p className="mt-1.5">
            When you create a Krikbuzz Live account, we collect your name, email address, and a securely hashed password handled by the backend authentication service. When you participate in matches, we store your over predictions, prediction scores, and fan chat messages associated with your account.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111815]">2. Local browser storage and offline cache</h2>
          <p className="mt-1.5">
            To keep scorecards readable during brief network drops and support offline viewing, the web client stores your session token, basic user profile, notification preference, and the most recent match deliveries in your browser&apos;s local storage. Clearing your browser site data removes this cache immediately.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111815]">3. Fan chat moderation and Q&A</h2>
          <p className="mt-1.5">
            Messages sent to fan chat may be checked automatically to prevent abuse and spam. Questions submitted to &quot;Ask the Match&quot; are processed against stored ball-by-ball match records to produce grounded answers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111815]">4. Voice input and notifications</h2>
          <p className="mt-1.5">
            If you choose to enable wicket alerts, the browser displays desktop or mobile notifications only while permission is granted. Voice input in &quot;Ask the Match&quot; uses your browser&apos;s built-in speech recognition API only after you tap the microphone button.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111815]">5. Data retention and contact</h2>
          <p className="mt-1.5">
            You may request deletion of your account data or ask privacy questions by contacting{' '}
            <a
              href={`mailto:${APP_CONFIG.supportEmail}`}
              className="font-medium text-[#0B6E4F] hover:underline"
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
