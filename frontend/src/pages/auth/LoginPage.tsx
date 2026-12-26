import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Apple, ArrowLeft, ArrowRight, ChevronDown, Eye, EyeOff, Flower2, MessageCircle, LoaderCircle, Phone } from "lucide-react";

type LoginMode = "mobile" | "password";
type LoginSubmission = { mode: LoginMode; mobile: string; countryCode: string; email: string; password: string; code: string };
type LoginPageProps = {
  onBack: () => void;
  onGuest: () => void;
  onCreateAccount?: () => void;
  onForgotPassword?: (email: string) => Promise<void>;
  onSubmit?: (values: LoginSubmission) => Promise<void>;
  onSocialAuth?: (provider: "whatsapp" | "google" | "apple") => Promise<void>;
};

const containerMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};
const itemMotion = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.42, ease: "easeOut" } },
};

export default function LoginPage({ onBack, onGuest, onCreateAccount, onForgotPassword, onSubmit, onSocialAuth }: LoginPageProps) {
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
    document.title = "Sign In | SARI — Heritage Silks";
    return () => { document.title = previousTitle; };
  }, []);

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
      if (mode === "mobile" && !codeSent) { setCodeSent(true); setMessage("We sent a six-digit code. It expires in five minutes."); }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn’t sign you in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function social(provider: "whatsapp" | "google" | "apple") {
    setMessage("");
    if (!onSocialAuth) {
      setMessage(`${provider[0].toUpperCase()}${provider.slice(1)} sign-in is not connected yet.`);
      return;
    }
    setSubmitting(true);
    try {
      await onSocialAuth(provider);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That sign-in option is unavailable right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return <MotionConfig reducedMotion="user">
    <motion.main variants={containerMotion} initial="initial" animate="animate" className="min-h-svh bg-[#FAF9F6] px-5 pb-8 text-[#1F1F1F] [font-family:Inter,Arial,sans-serif] sm:px-7">
      <div className="mx-auto w-full max-w-md">
        <motion.header variants={itemMotion} className="grid h-[76px] grid-cols-[44px_1fr_44px] items-center">
          <button type="button" onClick={onBack} aria-label="Go back" className="flex size-11 items-center justify-center rounded-full text-[#4E0D1B] transition-colors hover:bg-[#4E0D1B]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E0D1B]"><ArrowLeft size={20}/></button>
          <div className="flex flex-col items-center leading-none" aria-label="SARI Heritage Silks">
            <div className="flex items-center gap-1.5 text-[#4E0D1B]"><span className="font-['Playfair_Display',Georgia,serif] text-[25px] font-medium tracking-[.25em]">SARI</span><Flower2 size={17} strokeWidth={1.5}/></div>
            <span className="mt-1 text-[9px] font-semibold tracking-[.25em] text-[#6B6B6B]">HERITAGE SILKS</span>
          </div>
          <button type="button" onClick={onGuest} className="flex min-h-11 items-center justify-end rounded-full text-sm font-medium text-[#6B6B6B] transition-colors hover:text-[#4E0D1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E0D1B]">Skip</button>
        </motion.header>

        <motion.div variants={itemMotion} className="relative mt-1 h-[176px] overflow-hidden rounded-2xl bg-[#4E0D1B] sm:h-[192px]">
          <motion.img layoutId="hero-image" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 120, damping: 15 }} src="/vastraa/maroon.webp" alt="Draped maroon silk saree with a beige-gold zari border" className="absolute inset-0 h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#2C0710]/70 via-[#2C0710]/10 to-transparent" aria-hidden="true"/>
          <p className="absolute bottom-4 left-4 font-['Playfair_Display',Georgia,serif] text-lg text-white sm:bottom-5 sm:left-5 sm:text-xl">Woven for the moments you keep.</p>
        </motion.div>

        <motion.section variants={itemMotion} className="pt-7 text-center sm:pt-8" aria-labelledby="login-title">
          <motion.h1 id="login-title" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.48, ease: "easeOut" }} className="font-['Playfair_Display',Georgia,serif] text-[36px] leading-tight text-[#4E0D1B]">Sign In</motion.h1>
          <p className="mt-1.5 text-[15px] text-[#6B6B6B]">{mode === "mobile" ? "Enter your mobile number to get started" : "Welcome back. Sign in with your email"}</p>
        </motion.section>

        <motion.div variants={itemMotion} className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.form key={mode} onSubmit={submit} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22, ease: "easeOut" }}>
              {mode === "mobile" ? <>
                <label htmlFor="login-mobile" className="mb-2 block text-[11px] font-semibold tracking-[.16em] text-[#6B6B6B]">MOBILE NUMBER</label>
                <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 150, damping: 18 }} className="flex min-h-[56px] items-center rounded-xl border border-[#D9D5CE] bg-white px-3 transition-[border-color,box-shadow] focus-within:border-[#C5A059] focus-within:ring-2 focus-within:ring-[#C5A059]/25">
                  <label className="sr-only" htmlFor="country-code">Country calling code</label>
                  <div className="relative flex shrink-0 items-center"><select id="country-code" value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="h-11 max-w-[112px] appearance-none bg-transparent pr-5 text-sm font-medium text-[#1F1F1F] focus-visible:outline-2 focus-visible:outline-[#4E0D1B]"><option value="+91">🇮🇳 +91</option></select><ChevronDown size={14} className="pointer-events-none absolute right-1 text-[#6B6B6B]"/></div>
                  <span className="h-7 w-px bg-[#E4E0D9]" aria-hidden="true"/>
                  <input id="login-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" placeholder="10-digit mobile number" value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))} aria-describedby={message ? "login-message" : undefined} className="h-11 min-w-0 flex-1 bg-transparent pl-3 text-base text-[#1F1F1F] outline-none placeholder:text-[#92908B]" required />
                </motion.div>
                {codeSent && <div className="mt-4"><label htmlFor="login-otp" className="mb-2 block text-[11px] font-semibold tracking-[.16em] text-[#6B6B6B]">SIX-DIGIT CODE</label><input id="login-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" className="min-h-[56px] w-full rounded-xl border border-[#D9D5CE] bg-white px-4 text-base tracking-[.25em] outline-none focus:border-[#C5A059] focus:ring-2 focus:ring-[#C5A059]/25" value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,"").slice(0,6))} required /></div>}
              </> : <div className="space-y-4">
                <div><label htmlFor="login-email" className="mb-2 block text-[11px] font-semibold tracking-[.16em] text-[#6B6B6B]">EMAIL ADDRESS</label><input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-[56px] w-full rounded-xl border border-[#D9D5CE] bg-white px-4 text-base text-[#1F1F1F] outline-none transition-[border-color,box-shadow] placeholder:text-[#92908B] focus:border-[#C5A059] focus:ring-2 focus:ring-[#C5A059]/25" required /></div>
                <div><label htmlFor="login-password" className="mb-2 block text-[11px] font-semibold tracking-[.16em] text-[#6B6B6B]">PASSWORD</label><div className="flex min-h-[56px] items-center rounded-xl border border-[#D9D5CE] bg-white px-4 transition-[border-color,box-shadow] focus-within:border-[#C5A059] focus-within:ring-2 focus-within:ring-[#C5A059]/25"><input id="login-password" type={passwordVisible ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-[54px] min-w-0 flex-1 bg-transparent text-base text-[#1F1F1F] outline-none" required/><button type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? "Hide password" : "Show password"} className="flex size-11 items-center justify-center text-[#6B6B6B] focus-visible:outline-2 focus-visible:outline-[#4E0D1B]">{passwordVisible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div><button type="button" onClick={async()=>{try{await onForgotPassword?.(email);setMessage("If that account exists, a reset link has been sent.")}catch(error){setMessage(error instanceof Error?error.message:"We could not send a reset link.")}}} className="mt-2 min-h-10 text-sm text-[#4E0D1B] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4E0D1B]">Forgot password?</button></div>
              </div>}

              <motion.button type="submit" disabled={submitting} whileTap={{ scale: 0.96 }} whileHover={{ scale: 1.01 }} transition={{ type: "spring", stiffness: 400, damping: 20 }} className="mt-5 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-[#4E0D1B] px-4 text-[13px] font-semibold tracking-[.18em] text-white shadow-[0_9px_22px_rgba(78,13,27,0.16)] transition-colors hover:bg-[#3D0A15] disabled:cursor-wait disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#C5A059]">
                {submitting ? <><LoaderCircle size={19} className="animate-spin"/>PLEASE WAIT</> : <>CONTINUE<ArrowRight size={17}/></>}
              </motion.button>
            </motion.form>
          </AnimatePresence>

          <button type="button" onClick={() => { setMessage(""); setCodeSent(false); setCode(""); setMode((current) => current === "mobile" ? "password" : "mobile"); }} className="mx-auto mt-4 flex min-h-11 items-center justify-center px-2 text-sm font-medium text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4 transition-colors hover:text-[#2C0710] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E0D1B]">{mode === "mobile" ? "Login with password instead" : "Login with mobile number instead"}</button>
          {message && <p id="login-message" role="status" aria-live="polite" className="mt-2 rounded-lg bg-[#4E0D1B]/5 px-3 py-2 text-center text-sm text-[#4E0D1B]">{message}</p>}
        </motion.div>

        <motion.div variants={itemMotion} className="mt-6 flex items-center gap-3" aria-label="Other sign-in options"><span className="h-px flex-1 bg-[#E4E0D9]"/><span className="whitespace-nowrap text-[10px] font-semibold tracking-[.16em] text-[#6B6B6B]">OR CONTINUE WITH</span><span className="h-px flex-1 bg-[#E4E0D9]"/></motion.div>
        <motion.div variants={itemMotion} className="mt-4 flex justify-center gap-4">
          <SocialButton label="WhatsApp" onClick={() => social("whatsapp")}><span className="relative flex size-5 items-center justify-center"><MessageCircle size={20}/><Phone size={9} className="absolute"/></span></SocialButton>
          <SocialButton label="Google" onClick={() => social("google")}><GoogleMark/></SocialButton>
          <SocialButton label="Apple" onClick={() => social("apple")}><Apple size={20} fill="currentColor" strokeWidth={1.5}/></SocialButton>
        </motion.div>

        <motion.div variants={itemMotion} className="mt-6 space-y-2 text-center text-sm text-[#6B6B6B]">
          <p>New to SARI? <button type="button" onClick={() => onCreateAccount ? onCreateAccount() : setMessage("Account creation is not connected yet.")} className="font-semibold text-[#4E0D1B] underline decoration-[#C5A059] underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4E0D1B]">Create an account</button></p>
          <button type="button" onClick={onGuest} className="min-h-10 px-3 font-medium text-[#4E0D1B] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4E0D1B]">Explore as guest</button>
        </motion.div>

        <motion.p variants={itemMotion} className="mx-auto mt-3 max-w-sm text-center text-xs leading-5 text-[#6B6B6B]">By continuing, you agree to our <button type="button" onClick={() => setMessage("Terms of Service will be available soon.")} className="underline underline-offset-2">Terms of Service</button> and <button type="button" onClick={() => setMessage("Privacy Policy will be available soon.")} className="underline underline-offset-2">Privacy Policy</button>.</motion.p>
      </div>
    </motion.main>
  </MotionConfig>;
}

function SocialButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <motion.button type="button" aria-label={`Continue with ${label}`} onClick={onClick} whileTap={{ scale: 0.92 }} whileHover={{ y: -2 }} transition={{ type: "spring", stiffness: 380, damping: 20 }} className="flex size-12 items-center justify-center rounded-full border border-[#D9D5CE] bg-white text-[#4E0D1B] shadow-[0_3px_10px_rgba(78,13,27,0.04)] transition-colors hover:border-[#C5A059] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E0D1B]">{children}</motion.button>;
}

function GoogleMark() {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.52h3.24c1.9-1.75 2.98-4.32 2.98-7.37Z"/><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.4l-3.24-2.52c-.9.6-2.04.95-3.38.95-2.6 0-4.8-1.76-5.58-4.12H3.08v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.42 13.91a6.01 6.01 0 0 1 0-3.82V7.49H3.08a10 10 0 0 0 0 9.02l3.34-2.6Z"/><path fill="#EA4335" d="M12 5.97c1.47 0 2.79.5 3.83 1.52l2.87-2.87C16.96 3 14.7 2 12 2a10 10 0 0 0-8.92 5.49l3.34 2.6C7.2 7.73 9.4 5.97 12 5.97Z"/></svg>;
}
