import { createFileRoute } from "@tanstack/react-router";
import { SiteLayout } from "@/components/jasda/SiteLayout";
import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy notice — JASDA Stores" }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <SiteLayout>
      <article className="mx-auto max-w-2xl px-5 py-14 text-ink sm:py-20">
        <h1 className="font-display text-4xl uppercase sm:text-5xl">Privacy notice</h1>
        <p className="mt-3 text-sm text-subtle">
          Last updated 10 December 2026 (version {PRIVACY_NOTICE_VERSION})
        </p>
        <div className="mt-8 grid gap-5 text-base leading-relaxed">
          <p>
            JASDA Stores (Jos, Plateau State, Nigeria) collects the details you give us when you
            order: your name, phone number, email, delivery address and city/state, what you bought
            and how much you paid. We use them to process and deliver your order, send your receipt,
            and contact you about that order.
          </p>
          <p>
            <strong>Optional questions.</strong> How you heard about us, what you plan to use the
            product for and whether you've bought before help us understand our customers and
            improve our products. You can skip them.
          </p>
          <p>
            <strong>Marketing and reminders.</strong> We only send product news, offers or
            replenishment reminders if you tick the matching box. Each choice is recorded separately
            with the date. You can stop at any time by messaging us on WhatsApp (+234 817 091 7228)
            or <mark className="bg-brand px-1 text-ink">[OWNER TO CONFIRM: business email]</mark>.
          </p>
          <p>
            <strong>Payments.</strong> Card and bank payments are processed by Paystack. We never
            see or store your card details.
          </p>
          <p>
            <strong>Who else sees your data.</strong> Our website and database are hosted by service
            providers (Vercel and Supabase) who store it on our behalf. We do not sell your data.
          </p>
          <p>
            <strong>How long we keep it.</strong> Order and payment records are kept for 6 years,
            for accounting and tax purposes. Marketing preferences are kept until you change them.
          </p>
          <p>
            <strong>Your rights.</strong> Under the Nigeria Data Protection Act 2023 you can ask to
            see, correct or delete your data, or withdraw consent. Contact us on WhatsApp or email
            above.
          </p>
        </div>
      </article>
    </SiteLayout>
  );
}
