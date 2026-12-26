import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Apple, ArrowLeft, ArrowRight, ChevronDown, Eye, EyeOff, Globe, LoaderCircle, MessageCircle } from "lucide-react";
import { brand, whatsappHref } from "../../config/brand";
import { fadeUp, imageSettle, pressMotion, staggerContainer } from "../../lib/motion";

type LoginMode = "mobile" | "password";
type SocialProvider = "whatsapp" | "google" | "apple";
type LoginSubmission = { mode: LoginMode; mobile: string; countryCode: string; email: string; password: string; code: string };
type LoginPageProps = {
  onBack: () => void;
  onGuest: () => void;
  onCreateAccount?: () => void;
  onForgotPassword?: (email: string) => Promise<void>;
  onSubmit?: (values: LoginSubmission) => Promise<void>;
  onPolicy?: (page: "terms" | "privacy") => void;
  onSocialAuth?: (provider: SocialProvider) => void;
};

export default function LoginPage({ onBack, onGuest, onCreateAccount, onForgotPassword, onSubmit, onPolicy, onSocialAuth }: LoginPageProps) {
  const [mode, setMode] = useState<LoginMode>("mobile");
  const [countryCode, setCountryCode] = useState("+91");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `Sign In | ${brand.name}`;
    return () => { document.title = previousTitle; };
  }, []);

  function handleSocial(provider: SocialProvider) {
    if (onSocialAuth) {
      onSocialAuth(provider);
      return;
    }
    if (provider === "whatsapp") {
      const link = whatsappHref(`Namaste ${brand.name}, I would like help signing in or choosing a saree.`);
      if (link) {
        window.open(link, "_blank", "noopener,noreferrer");
        return;
      }
      setMessage("WhatsApp assistance is almost ready. Add your shop number in frontend/src/config/brand.ts, or continue with mobile or email below.");
      return;
    }
    setMessage(`${provider === "google" ? "Google" : "Apple"} sign-in is not connected yet. Please continue with mobile, email, or as a guest.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (mode === "mobile" && !/^\d{10}$/.test(mobile)) {
      setMessage("Enter a valid 10-digit mobile number.");
      return;
    }
    if (!onSubmit) {
      setMessage("Sign-in is not connected yet. You can continue browsing as a guest.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ mode, mobile, countryCode, email, password, code: codeSent ? code : "" });
      if (mode === "mobile" && !codeSent) {
        setCodeSent(true);
        setMessage("We sent a six-digit code. It expires in five minutes.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn’t sign you in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <MotionConfig reducedMotion="user">
    <motion.main variants={staggerContainer} initial="hidden" animate="show" className="min-h-svh bg-[#FAF6F4] px-5 pb-10 text-[#27151A] [font-family:Inter,Arial,sans-serif] sm:px-7">
      <div className="mx-auto w-full max-w-md">
        <motion.header variants={fadeUp} className="grid h-[78px] grid-cols-[40px_1fr_40px] items-center gap-2">
          <button type="button" onClick={onBack} aria-label="Go back" className="flex size-10 items-center justify-center rounded-full text-[#4E0D1B] transition-colors hover:bg-[#4E0D1B]/5"><ArrowLeft size={20} /></button>
          <div className="flex min-w-0 flex-col items-center leading-none" aria-label={brand.name}>
            <div className="flex items-center justify-center gap-1 text-[#4E0D1B]">
              <span className="font-['Playfair_Display',Georgia,serif] text-[17px] font-medium tracking-[.07em] sm:text-[21px]">SUMITRA</span>
              <span className="font-['Cormorant_Garamond',Georgia,serif] text-[20px] font-medium italic tracking-[.02em] sm:text-[24px]">COLLECTION</span>
            </div>
            <span className="mt-1.5 text-[13px] font-semibold tracking-[.08em] text-[#6A565B]">{brand.tagline.toUpperCase()}</span>
          </div>
          <button type="button" onClick={onGuest} className="flex min-h-10 items-center justify-end rounded-full text-[13px] font-medium text-[#6A565B] transition-colors hover:text-[#4E0D1B]">Skip</button>
        </motion.header>

        <motion.div variants={fadeUp} className="relative mt-2 h-[176px] overflow-hidden rounded-2xl bg-[#4E0D1B] sm:h-[196px]">
          <motion.img {...imageSettle} src="/sumitra/maroon.webp" alt="Draped deep maroon silk saree with a gold zari border from Sumitra Collection" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[50%_18%]" />
          <div className="auth-visual-scrim absolute inset-0" aria-hidden="true" />
          <p className="absolute bottom-4 left-4 font-['Cormorant_Garamond',Georgia,serif] text-[22px] font-medium italic leading-none text-white sm:bottom-5 sm:left-5 sm:text-[25px]">Woven for the moments you keep.</p>
        </motion.div>

        <motion.section variants={fadeUp} className="pt-7 text-center" aria-labelledby="login-title">
          <h1 id="login-title" className="font-['Playfair_Display',Georgia,serif] text-[34px] font-normal leading-tight text-[#4E0D1B]">Sign In</h1>
          <p className="mt-1.5 text-sm text-[#6A565B]">{mode === "mobile" ? "Enter your mobile number to get started" : "Welcome back. Sign in with your email"}</p>
        </motion.section>

        <motion.div variants={fadeUp} className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.form key={mode} onSubmit={submit} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.24, ease: "easeOut" }}>
              {mode === "mobile" ? <>
                <label htmlFor="login-mobile" className="mb-2 block text-[13px] font-semibold text-[#6A565B]">Mobile number</label>
                <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 150, damping: 18 }} className="field-control flex min-h-[54px] items-center px-3">
                  <label className="sr-only" htmlFor="country-code">Country calling code</label>
                  <div className="relative flex shrink-0 items-center">
                    <select id="country-code" value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="h-11 max-w-[104px] appearance-none bg-transparent pr-5 text-[15px] font-medium text-[#27151A]">
                      <option value="+91">🇮🇳 +91</option>
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-1 text-[#6A565B]" />
                  </div>
                  <input id="login-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" placeholder="10-digit mobile number" value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))} aria-describedby={message ? "login-message" : undefined} className="numeric h-11 min-w-0 flex-1 bg-transparent pl-3 text-base text-[#27151A] outline-none placeholder:text-[#8C7B7F]" required />
                </motion.div>
                {codeSent && <div className="mt-4">
                  <label htmlFor="login-otp" className="mb-2 block text-[13px] font-semibold text-[#6A565B]">Six-digit code</label>
                  <input id="login-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" className="field-control numeric min-h-[54px] tracking-[.25em]" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
                </div>}
              </> : <div className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="mb-2 block text-[13px] font-semibold text-[#6A565B]">Email address</label>
                  <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} className="field-control min-h-[54px]" required />
                </div>
                <div>
                  <label htmlFor="login-password" className="mb-2 block text-[13px] font-semibold text-[#6A565B]">Password</label>
                  <div className="field-control flex min-h-[54px] items-center px-4">
                    <input id="login-password" type={passwordVisible ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-[52px] min-w-0 flex-1 bg-transparent text-base text-[#27151A] outline-none" required />
                    <button type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? "Hide password" : "Show password"} className="flex size-11 items-center justify-center rounded-full text-[#6A565B]">{passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                  </div>
                  <button type="button" onClick={async () => { try { await onForgotPassword?.(email); setMessage("If that account exists, a reset link has been sent."); } catch (error) { setMessage(error instanceof Error ? error.message : "We could not send a reset link."); } }} className="mt-2 min-h-10 text-[13px] text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4">Forgot password?</button>
                </div>
              </div>}

              <motion.button type="submit" disabled={submitting} {...pressMotion} className="btn-primary mt-4 w-full disabled:cursor-wait disabled:opacity-80">
                {submitting ? <><LoaderCircle size={19} className="animate-spin" />Please wait…</> : <>Continue<ArrowRight size={17} /></>}
              </motion.button>
            </motion.form>
          </AnimatePresence>

          <button type="button" onClick={() => { setMessage(""); setCodeSent(false); setCode(""); setMode((current) => current === "mobile" ? "password" : "mobile"); }} className="mx-auto mt-3 flex min-h-10 items-center justify-center px-2 text-[13px] font-medium text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4 transition-colors hover:text-[#3A0914]">{mode === "mobile" ? "Login with password instead" : "Login with mobile number instead"}</button>
          {message && <p id="login-message" role="status" aria-live="polite" className="mt-2 rounded-xl bg-[#4E0D1B]/5 px-3 py-2.5 text-center text-[13px] leading-5 text-[#4E0D1B]">{message}</p>}

          <div className="my-5 text-center text-[13px] font-medium text-[#6A565B]">or continue with</div>
          <div className="grid gap-2.5">
            <motion.button type="button" onClick={() => handleSocial("whatsapp")} {...pressMotion} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6D7DA] bg-white px-4 text-[13px] font-medium text-[#27151A] transition hover:border-[#C5A059] hover:bg-[#FAF6F4]"><MessageCircle size={17} className="text-[#4E0D1B]" />Continue with WhatsApp</motion.button>
            <div className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2">
              <motion.button type="button" onClick={() => handleSocial("google")} {...pressMotion} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#27151A] transition hover:border-[#C5A059] hover:bg-[#FAF6F4]"><Globe size={17} className="text-[#4E0D1B]" />Continue with Google</motion.button>
              <motion.button type="button" onClick={() => handleSocial("apple")} {...pressMotion} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E6D7DA] bg-white px-3 text-[13px] font-medium text-[#27151A] transition hover:border-[#C5A059] hover:bg-[#FAF6F4]"><Apple size={17} />Continue with Apple</motion.button>
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="mt-6 space-y-1.5 text-center text-[13px] text-[#6A565B]">
          <p>New to {brand.name}? <button type="button" onClick={() => onCreateAccount ? onCreateAccount() : setMessage("Account creation is not connected yet.")} className="font-semibold text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4">Create an account</button></p>
          <button type="button" onClick={onGuest} className="min-h-10 px-3 font-medium text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4">Explore as guest</button>
        </motion.div>

        <motion.p variants={fadeUp} className="mx-auto mt-2 max-w-sm text-center text-[13px] leading-5 text-[#6A565B]">By continuing, you agree to our <button type="button" onClick={() => onPolicy?.("terms")} className="underline underline-offset-2">Terms of Service</button> and <button type="button" onClick={() => onPolicy?.("privacy")} className="underline underline-offset-2">Privacy Policy</button>.</motion.p>
      </div>
    </motion.main>
  </MotionConfig>;
}
