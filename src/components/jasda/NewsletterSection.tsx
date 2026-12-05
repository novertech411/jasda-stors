import { useState } from "react";
import { ArrowRight } from "lucide-react";

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail("");
  };

  return (
    <section className="border-t border-hairline bg-background py-20 md:py-24">
      <div className="mx-auto max-w-2xl px-5 text-center md:px-10">
        <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-brand-deep">
          The Journal
        </span>
        <h2 className="mt-3 font-serif text-4xl font-normal text-ink md:text-5xl">
          Join the JASDA List
        </h2>
        <p className="mt-3 text-[14px] text-subtle">
          Receive early access to small-batch harvests, restock alerts and botanical care notes.
        </p>

        {submitted ? (
          <div className="mt-8 border border-hairline bg-cream px-6 py-4 text-[13px] text-ink">
            Thank you for subscribing. Your welcome note is on its way.
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row sm:gap-0"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email address"
              className="h-12 flex-1 border border-ink/30 bg-background px-4 text-[13px] text-ink placeholder:text-subtle focus:border-ink focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 bg-ink px-7 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-brand hover:text-ink"
            >
              Subscribe
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
