import AuthLayout from "../auth/AuthLayout";
import { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { apiRequest as request } from "../../lib/api";

import { fadeUp, pressMotion, staggerContainer } from "../../lib/motion";
import { field, button } from "../PageFrame";

export default function ResetPasswordPage({
  token,
  onBack,
  onDone,
  onHome,
}: {
  token: string;
  onHome: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <AuthLayout
      title={done ? "Password updated" : "Reset password"}
      onHome={onHome}
      onBack={onBack}
    >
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
            try {
              await request("/auth/password-reset/complete", {
                method: "POST",
                body: JSON.stringify({ token, password }),
              });
              setDone(true);
            } catch (caught) {
              setError((caught as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {done ? (
            <>
              <p className="text-sm leading-7 text-[#6A565B]">
                Your password is ready. Sign in with your new password to return to your Sumitra
                Collection account.
              </p>
              <motion.button type="button" onClick={onDone} {...pressMotion} className={button}>
                Return to sign in
              </motion.button>
            </>
          ) : (
            <>
              <p className="text-[13px] leading-6 text-[#6A565B]">
                Choose a safe password for your Sumitra Collection account. The reset link can only
                be used once.
              </p>
              <label className="grid gap-1.5 text-[13px] font-medium text-[#5B444A]">
                New password
                <div className="field-control flex min-h-[54px] items-center px-4">
                  <input
                    className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#27151A] outline-none"
                    type={passwordVisible ? "text" : "password"}
                    minLength={10}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    required
                    placeholder="New strong password"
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
                    <LoaderCircle size={17} className="animate-spin" /> Updating password…
                  </>
                ) : (
                  "Update password"
                )}
              </motion.button>
            </>
          )}
        </motion.form>
      </motion.div>
    </AuthLayout>
  );
}
