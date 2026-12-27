import { useEffect, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Wordmark from "../../storefront/Wordmark";
import { brand } from "../../config/brand";
import "./account.css";

export default function AuthLayout({
  title,
  description,
  children,
  onHome,
  onBack,
  register = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onHome: () => void;
  onBack?: () => void;
  register?: boolean;
}) {
  useEffect(() => {
    const previous = document.title;
    document.title = title + " | " + brand.name;
    return () => {
      document.title = previous;
    };
  }, [title]);
  return (
    <main className="auth-layout">
      <div className="auth-photo" aria-hidden="true">
        <img
          alt=""
          src={register ? "/sumitra/wedding.webp" : "/sumitra/festive.webp"}
          style={{ objectPosition: register ? "77% top" : "85% top" }}
        />
      </div>
      <section className="auth-panel">
        <button className="auth-back" onClick={onBack || onHome}>
          <ArrowLeft size={17} />
          {onBack ? "Back to sign in" : "Back to shop"}
        </button>
        <div className="auth-inner">
          <Wordmark onHome={onHome} />
          <h1>{title}</h1>
          {description && <p className="auth-description">{description}</p>}
          {children}
        </div>
      </section>
    </main>
  );
}
