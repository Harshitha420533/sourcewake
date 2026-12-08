"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export default function AuthPage() {
  const router = useRouter();

  const [isLogin, setIsLogin] = useState(true);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setMessage("");
    setLoading(true);

    try {
      /*
       * LOGIN
       */
      if (isLogin) {
        const {
          error: loginError,
        } = await supabase.auth.signInWithPassword(
          {
            email,
            password,
          }
        );

        if (loginError) {
          throw loginError;
        }

        router.push("/");
        router.refresh();

        return;
      }

      /*
       * REGISTRATION
       */
      if (!name.trim()) {
        throw new Error(
          "Please enter your full name."
        );
      }

      if (password.length < 6) {
        throw new Error(
          "Password must be at least 6 characters."
        );
      }

      const {
        data,
        error: signupError,
      } = await supabase.auth.signUp({
        email,
        password,

        options: {
          data: {
            full_name: name.trim(),
          },
        },
      });

      if (signupError) {
        throw signupError;
      }

      /*
       * If email confirmation is enabled,
       * Supabase will not immediately log
       * the user in.
       */
      if (!data.session) {
        setMessage(
          "Account created! Check your email to verify your account."
        );

        setIsLogin(true);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          "Something went wrong. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="background-grid" />

      <section className="auth-card">

        <div className="brand">
          <div className="brand-mark">
            SW
          </div>

          <div>
            <h1>SourceWake</h1>
            <p>
              Every spill leaves a wake.
            </p>
          </div>
        </div>

        <div className="heading">
          <h2>
            {isLogin
              ? "Welcome back"
              : "Create your account"}
          </h2>

          <p>
            {isLogin
              ? "Sign in to continue your maritime investigation."
              : "Create an account to start investigating maritime incidents."}
          </p>
        </div>

        {error && (
          <div className="alert error">
            {error}
          </div>
        )}

        {message && (
          <div className="alert success">
            {message}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="auth-form"
        >

          {!isLogin && (
            <div className="field">
              <label htmlFor="name">
                Full name
              </label>

              <input
                id="name"
                type="text"
                placeholder="Enter your name"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                autoComplete="name"
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="email">
              Email
            </label>

            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              autoComplete="email"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">
              Password
            </label>

            <input
              id="password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) =>
                setPassword(
                  event.target.value
                )
              }
              autoComplete={
                isLogin
                  ? "current-password"
                  : "new-password"
              }
              minLength={6}
              required
            />
          </div>

          <button
            type="submit"
            className="submit-button"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isLogin
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <div className="switch-auth">
          <span>
            {isLogin
              ? "Don't have an account?"
              : "Already have an account?"}
          </span>

          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError("");
              setMessage("");
            }}
          >
            {isLogin
              ? "Create account"
              : "Sign in"}
          </button>
        </div>

      </section>

      <style>{`
        * {
          box-sizing: border-box;
        }

        .auth-page {
          min-height: 100vh;
          background:
            radial-gradient(
              circle at 20% 20%,
              rgba(25, 93, 112, 0.25),
              transparent 32%
            ),
            radial-gradient(
              circle at 80% 80%,
              rgba(19, 64, 84, 0.3),
              transparent 35%
            ),
            #071216;

          color: #eaf7fa;

          display: flex;
          align-items: center;
          justify-content: center;

          padding: 32px;

          position: relative;
          overflow: hidden;
        }

        .background-grid {
          position: absolute;
          inset: 0;

          background-image:
            linear-gradient(
              rgba(255,255,255,0.025) 1px,
              transparent 1px
            ),
            linear-gradient(
              90deg,
              rgba(255,255,255,0.025) 1px,
              transparent 1px
            );

          background-size: 48px 48px;

          mask-image:
            radial-gradient(
              ellipse at center,
              black 30%,
              transparent 75%
            );
        }

        .auth-card {
          width: 100%;
          max-width: 460px;

          position: relative;
          z-index: 2;

          background:
            rgba(10, 25, 31, 0.88);

          border:
            1px solid
            rgba(125, 211, 230, 0.16);

          border-radius: 24px;

          padding: 38px;

          box-shadow:
            0 30px 100px
            rgba(0, 0, 0, 0.45),
            inset 0 1px 0
            rgba(255,255,255,0.04);

          backdrop-filter: blur(20px);
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 13px;

          margin-bottom: 34px;
        }

        .brand-mark {
          width: 46px;
          height: 46px;

          border-radius: 13px;

          display: flex;
          align-items: center;
          justify-content: center;

          background:
            linear-gradient(
              135deg,
              #4dd7e9,
              #19758b
            );

          color: #041015;

          font-weight: 900;
          letter-spacing: -1px;

          box-shadow:
            0 8px 25px
            rgba(77, 215, 233, 0.22);
        }

        .brand h1 {
          margin: 0;

          font-size: 21px;
          letter-spacing: -0.4px;
        }

        .brand p {
          margin: 3px 0 0;

          color: #7e9ca4;

          font-size: 11px;
        }

        .heading {
          margin-bottom: 25px;
        }

        .heading h2 {
          margin: 0 0 8px;

          font-size: 28px;
          letter-spacing: -0.8px;
        }

        .heading p {
          margin: 0;

          color: #89a5ac;

          font-size: 13px;
          line-height: 1.6;
        }

        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .field {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .field label {
          font-size: 12px;

          color: #a9c2c8;

          font-weight: 600;
        }

        .field input {
          width: 100%;

          border: 1px solid
            rgba(135, 190, 202, 0.15);

          background:
            rgba(2, 12, 16, 0.7);

          color: #edfaff;

          border-radius: 11px;

          padding:
            13px 14px;

          outline: none;

          font-size: 14px;

          transition:
            border-color 0.2s,
            box-shadow 0.2s;
        }

        .field input::placeholder {
          color: #526c73;
        }

        .field input:focus {
          border-color:
            rgba(77, 215, 233, 0.65);

          box-shadow:
            0 0 0 3px
            rgba(77, 215, 233, 0.08);
        }

        .submit-button {
          margin-top: 5px;

          border: none;

          border-radius: 11px;

          padding: 14px;

          background:
            linear-gradient(
              135deg,
              #54d9e9,
              #278ea3
            );

          color: #041015;

          font-size: 14px;

          font-weight: 800;

          cursor: pointer;

          transition:
            transform 0.2s,
            opacity 0.2s,
            box-shadow 0.2s;
        }

        .submit-button:hover:not(:disabled) {
          transform: translateY(-1px);

          box-shadow:
            0 10px 30px
            rgba(77, 215, 233, 0.2);
        }

        .submit-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .switch-auth {
          display: flex;
          align-items: center;
          justify-content: center;

          gap: 6px;

          margin-top: 24px;

          font-size: 12px;

          color: #708b92;
        }

        .switch-auth button {
          border: none;
          background: transparent;

          color: #54d9e9;

          cursor: pointer;

          font-weight: 700;

          padding: 0;
        }

        .switch-auth button:hover {
          text-decoration: underline;
        }

        .alert {
          border-radius: 10px;

          padding: 11px 13px;

          margin-bottom: 17px;

          font-size: 12px;

          line-height: 1.5;
        }

        .alert.error {
          background:
            rgba(255, 70, 70, 0.08);

          border:
            1px solid
            rgba(255, 100, 100, 0.18);

          color: #ff9d9d;
        }

        .alert.success {
          background:
            rgba(70, 220, 160, 0.08);

          border:
            1px solid
            rgba(70, 220, 160, 0.18);

          color: #82e7c1;
        }

        @media (max-width: 520px) {
          .auth-page {
            padding: 18px;
          }

          .auth-card {
            padding: 27px 22px;
            border-radius: 20px;
          }

          .heading h2 {
            font-size: 24px;
          }
        }
      `}</style>
    </main>
  );
}