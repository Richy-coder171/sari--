import AuthLayout from "../auth/AuthLayout";
import { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, LoaderCircle, MessageCircle } from "lucide-react";
import { apiRequest as request } from "../../lib/api";
import { brand, whatsappHref } from "../../config/brand";
import { fadeUp, pressMotion, staggerContainer } from "../../lib/motion";
import { field, button } from "../PageFrame";
import type { User } from "../../types";

export default function CreateAccountPage({
  onBack,
  onCreated,
  onGuest,
  onPolicy,
}: {
  onBack: () => void;
  onCreated: (user: User) => void;
  onGuest?: () => void;
  onPolicy?: (page: "terms" | "privacy") => void;
}) {
  const [values, setValues] = useState({ fullName: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  function social(provider: "whatsapp" | "google" | "apple") {
    if (provider === "whatsapp") {
      const link = whatsappHref(`Namaste ${brand.name}, I would like help creating an account.`);
      if (link) {
        window.open(link, "_blank", "noopener,noreferrer");
        return;
      }
      setMessage("WhatsApp sign-up is unavailable. Create an account with email.");
      return;
    }
    setMessage(
      `${provider === "google" ? "Google" : "Apple"} sign-up is unavailable. Create an account with email or continue as a guest.`,
    );
  }

  return (
    <AuthLayout register title="Create your account" onHome={onGuest || onBack} onBack={onBack}>
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="mx-auto mt-7 max-w-lg"
      >
        <motion.form
          variants={fadeUp}
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            setMessage("");
            try {
              const result = await request<{ user: User; csrfToken?: string }>("/auth/register", {
                method: "POST",
                body: JSON.stringify(values),
              });
              await request<{ csrfToken: string | null }>("/auth/me");
              onCreated(result.user);
            } catch (caught) {
              setError((caught as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="text-sm leading-6 text-[#6A565B]">
            Save your favourite weaves, check out faster and keep every order in one place.
          </p>
          <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
            Full name
            <input
              className={field}
              value={values.fullName}
              onChange={(event) => setValues({ ...values, fullName: event.target.value })}
              required
              autoComplete="name"
              placeholder="Your full name"
            />
          </label>
          <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
            Email address
            <input
              className={field}
              type="email"
              value={values.email}
              onChange={(event) => setValues({ ...values, email: event.target.value })}
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
            Password
            <div className="field-control flex min-h-[54px] items-center px-4">
              <input
                className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#27151A] outline-none"
                type={passwordVisible ? "text" : "password"}
                minLength={10}
                value={values.password}
                onChange={(event) => setValues({ ...values, password: event.target.value })}
                required
                autoComplete="new-password"
                placeholder="Create a strong password"
              />
              <button
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                className="flex size-10 items-center justify-center text-[#6A565B]"
              >
                {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <span className="text-[13px] font-normal leading-5 text-[#6A565B]">
              Use at least 10 characters with uppercase, lowercase and a number.
            </span>
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-[#4E0D1B]/5 px-3 py-2.5 text-[13px] text-[#8C1D2F]"
            >
              {error}
            </p>
          )}
          <motion.button {...pressMotion} disabled={busy} className={button}>
            {busy ? (
              <>
                <LoaderCircle size={17} className="animate-spin" /> Creating account…
              </>
            ) : (
              "Create account"
            )}
          </motion.button>
        </motion.form>

        <motion.div variants={fadeUp} className="mt-5 text-center">
          <p className="text-sm">
            Already have an account?{" "}
            <button className="under-link" onClick={onBack}>
              Sign in
            </button>
          </p>
          {whatsappHref() && (
            <button className="under-link" onClick={() => social("whatsapp")}>
              <MessageCircle size={16} /> Get help on WhatsApp
            </button>
          )}
          {message && (
            <p
              role="status"
              className="mt-3 rounded-xl bg-[#4E0D1B]/5 px-3 py-2.5 text-[13px] leading-5 text-[#4E0D1B]"
            >
              {message}
            </p>
          )}
          {onGuest && (
            <button
              type="button"
              onClick={onGuest}
              className="mt-4 min-h-10 px-3 text-[13px] font-medium text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4"
            >
              Just browsing? Explore as guest
            </button>
          )}
        </motion.div>
        <motion.p
          variants={fadeUp}
          className="mx-auto mt-4 max-w-sm text-center text-[13px] leading-5 text-[#6A565B]"
        >
          By creating an account, you agree to our{" "}
          <button
            type="button"
            onClick={() => onPolicy?.("terms")}
            className="underline underline-offset-2"
          >
            Terms of Service
          </button>{" "}
          and{" "}
          <button
            type="button"
            onClick={() => onPolicy?.("privacy")}
            className="underline underline-offset-2"
          >
            Privacy Policy
          </button>
          .
        </motion.p>
      </motion.div>
    </AuthLayout>
  );
}
