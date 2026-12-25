import { APP_CONFIG } from '../lib/config';

export function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-6 sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FF7939]">
        Legal
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F5F2]">
        Terms and Conditions
      </h1>
      <p className="mt-1 text-xs text-[#929292]">Last updated: December 23, 2026</p>

      <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#E2E2DD]">
        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">1. Acceptance of terms</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            By accessing or using Krikbuzz Live, you agree to follow these Terms and Conditions and applicable laws. If you do not agree with these terms, please stop using the service.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">2. Accounts and roles</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            You are responsible for keeping your account credentials secure and for activity performed under your login. Role permissions (such as fan and admin capabilities) are enforced by the server. Attempting to bypass access controls or rate limits is prohibited.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">3. Over predictions and leaderboard</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            Predictions are for entertainment only and carry no monetary value. Each fan may submit one prediction per over before that over starts. Exact bucket hits earn 10 points, adjacent buckets earn 3 points, and other results earn 0 points. Locked predictions cannot be changed after the over begins.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">4. Fan chat conduct</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            Fan chat is limited to 5 messages every 10 seconds per user. Abusive, harassing, hateful, or spam messages are blocked automatically (HTTP 422). Repeated violations may result in account suspension.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">5. Match data and demo simulation</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            The match with identifier <code className="rounded bg-[#242424] px-1 py-0.5 text-[#F5F5F2]">demo</code> is a continuous simulated cricket fixture designed for real-time testing and demonstration. Scorecards and commentary are generated from stored delivery records and provided without warranty of uninterrupted availability.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F5F5F2]">6. Contact</h2>
          <p className="mt-1.5 text-[#C8C8C4]">
            Questions about these terms can be sent to{' '}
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
