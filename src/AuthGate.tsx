import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './auth';

type Props = { children: ReactNode };
type AuthMode = 'google' | 'phone';

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>('google');
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signInWithGoogle() {
    if (!supabase) return;
    setBusy(true); setError('');
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (authError) { setError(authError.message); setBusy(false); }
  }

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const normalized = phone.replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
      setError('Enter your phone number with country code, for example +919876543210.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    const { error: authError } = await supabase.auth.signInWithOtp({ phone: normalized });
    if (authError) setError(authError.message);
    else { setPhone(normalized); setOtpSent(true); setMessage('A verification code has been sent. Enter it below.'); }
    setBusy(false);
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (!/^\d{6}$/.test(otp.trim())) { setError('Enter the 6-digit verification code.'); return; }
    setBusy(true); setError(''); setMessage('');
    const { error: authError } = await supabase.auth.verifyOtp({
      phone: phone.replace(/[\s()-]/g, ''),
      token: otp.trim(),
      type: 'sms',
    });
    if (authError) setError(authError.message);
    else setMessage('Phone verified. Your MoveLens account is ready.');
    setBusy(false);
  }

  async function signOut() {
    if (!supabase) return;
    setBusy(true);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    setBusy(false);
  }

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (loading) return <div className="auth-loading"><span className="brand-mark">♞</span><p>Preparing your MoveLens account…</p></div>;

  if (session) {
    const identity = session.user.email ?? session.user.phone ?? 'MoveLens player';
    return <div className="authenticated-shell">
      <div className="account-chip" title={identity}>
        <span className="account-avatar">{identity.slice(0, 1).toUpperCase()}</span>
        <span className="account-identity">{identity}</span>
        <button type="button" onClick={signOut} disabled={busy}>Sign out</button>
      </div>
      {children}
    </div>;
  }

  return <main className="auth-screen">
    <div className="auth-brand"><div className="brand-mark">♞</div><div><p className="eyebrow">CHESS ANALYSIS & TRAINING</p><h1>MoveLens</h1></div></div>
    <section className="auth-hero"><span className="auth-kicker">YOUR GAME. YOUR NEXT MOVE.</span><h2>See the move.<br/><span>Understand the game.</span></h2><p>Analyse your chess games, explore the best moves and improve with interactive practice.</p></section>
    <section className="auth-card">
      <h2>Welcome to MoveLens</h2><p className="auth-subtitle">Sign in or create your free account to continue.</p>
      <div className="auth-tabs"><button className={mode === 'google' ? 'active' : ''} onClick={() => {setMode('google');setError('');}}>Google</button><button className={mode === 'phone' ? 'active' : ''} onClick={() => {setMode('phone');setError('');}}>Phone number</button></div>
      {mode === 'google' ? <div className="auth-method"><button className="google-signin" onClick={signInWithGoogle} disabled={busy}><span className="google-g">G</span>{busy ? 'Connecting…' : 'Continue with Google'}</button><p className="auth-help">Use your Google account. New users will get an account automatically.</p></div> : <form className="phone-form" onSubmit={otpSent ? verifyOtp : requestOtp}>
        <label htmlFor="movelens-phone">Mobile number</label><input id="movelens-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+919876543210" disabled={otpSent}/>
        {otpSent && <><label htmlFor="movelens-otp">6-digit verification code</label><input id="movelens-otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456"/></>}
        <button className="primary auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : otpSent ? 'Verify and create account' : 'Send verification code'}</button>
        {otpSent && <button className="text-button auth-resend" type="button" onClick={() => {setOtpSent(false);setOtp('');setMessage('');setError('');}}>Change phone number</button>}
        <p className="auth-help">Include your country code. For India, numbers start with +91. SMS delivery depends on the configured provider.</p>
      </form>}
      {message && <p className="auth-success" role="status">{message}</p>}{error && <p className="auth-error" role="alert">{error}</p>}
      <p className="auth-terms">By continuing, you agree to use MoveLens responsibly. Your games and account data will be private to your account.</p>
    </section>
    <p className="auth-footer">Free to get started · Built for chess improvement</p>
  </main>;
}

function SetupScreen() {
  return <main className="auth-screen setup-screen">
    <div className="auth-brand"><div className="brand-mark">♞</div><div><p className="eyebrow">CHESS ANALYSIS & TRAINING</p><h1>MoveLens</h1></div></div>
    <section className="auth-card setup-card"><span className="setup-icon">⚙</span><h2>Connect your authentication project</h2><p className="auth-subtitle">The sign-in experience is ready, but this project needs its Supabase project credentials before accounts can be created.</p>
      <ol><li>Create a Supabase project.</li><li>Copy its Project URL and publishable/anon key.</li><li>Add them to a local <code>.env</code> file using the names below.</li><li>Enable Google and Phone providers in Supabase Auth.</li></ol>
      <pre>VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co{`\n`}VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_KEY</pre>
      <p className="auth-help">Never put a Supabase service-role key in frontend code. The browser must only use the publishable/anon key.</p>
    </section>
    <p className="auth-footer">Authentication setup · Supabase</p>
  </main>;
}
