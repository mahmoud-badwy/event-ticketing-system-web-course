import React, { createContext, useContext, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, NavLink, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import './styles.css';
function AuthForm({ register }) {
  const { authenticate, user, role, startupError } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try { await authenticate(register ? 'register' : 'login', fields); navigate('/dashboard', { replace: true }); }
    catch (err) { setError(err.message === 'Failed to fetch' ? 'Cannot reach the API. Check your connection.' : err.message); }
    finally { setBusy(false); }
  }
  return <main className="auth-layout"><aside className="hero"><div className="brand">◈ Eventline <span>{role}</span></div><div><p className="eyebrow">YOUR NEXT GREAT MOMENT</p><h1>{role === 'organizer' ? 'Bring people together.' : 'Make memories that last.'}</h1><p>{role === 'organizer' ? 'A dedicated space for managing your events and welcoming your audience.' : 'Your gateway to experiences, events and the people who make them special.'}</p></div><div className="ticket"><small>EVENTLINE / ACCESS PASS</small><strong>{role === 'organizer' ? 'Organizer' : 'Attendee'} portal</strong><span>✦ ━ ━ ━ ━ ━ ━ ━</span></div></aside><section className="form-area"><div className="form-card"><p className="eyebrow">{role} ACCOUNT</p><h2>{register ? 'Create your account' : 'Welcome back'}</h2><p>{register ? 'Start your Eventline journey.' : 'Sign in to your personal workspace.'}</p><form onSubmit={submit}>
  {register && <label>Full name<input name="name" autoComplete="name" required maxLength={80} placeholder="Your name" /></label>}
  <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
  <label>Password<span className="password"><input name="password" type={show ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} maxLength={72} placeholder="Your password" /><button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span></label>
  {register && <small>Use at least 8 characters (maximum 72 UTF-8 bytes).</small>}
  {(error || startupError) && <p className="error" role="alert">{error || startupError}</p>}
  <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button></form><p className="switch">{register ? 'Already have an account?' : 'New to Eventline?'} <Link to={register ? '/login' : '/signup'}>{register ? 'Sign in' : 'Create account'}</Link></p></div></section></main>;
}
export function ProtectedRoute({ children }) { const { user, loading } = useAuth(); return loading ? <main className="center">Restoring session…</main> : user ? children : <Navigate to="/login" replace />; }
const NavigationContext = createContext([]);
// Role-specific feature pages are injected by each portal's main.jsx (routes + links),
// so organizer pages never exist in the attendee app and vice versa.
export function PortalNav({ links = [] }) { return links.length ? <nav className="portal-nav" aria-label="Main">{links.map(l => <NavLink key={l.to} to={l.to} end={l.to === "/dashboard"}>{l.label}</NavLink>)}</nav> : null; }
export function DashboardLayout({ children, className = '' }) {
  const { role, logout } = useAuth();
  const links = useContext(NavigationContext);
  const navigation = [{ to: '/dashboard', label: role === "attendee" ? "Account" : "Overview" }, ...links.filter(link => link.to !== '/dashboard')];
  return <main className={`dashboard ${className}`.trim()}><header><Link className="brand portal-brand" to={role === "attendee" ? "/events" : "/dashboard"}>◈ Eventline <span>{role}</span></Link><div className="portal-actions"><PortalNav links={navigation} /><button onClick={logout}>Sign out</button></div></header><section>{children}</section></main>;
}
function Dashboard({ links }) {
  const { user, role } = useAuth();
  const modules = links.filter(link => link.to !== '/dashboard');
  return <DashboardLayout><div className="workspace-banner"><div><h1>Welcome, {user.name}.</h1><p>{role === "attendee" ? "Find your next event and keep your tickets in one place." : "Manage your events, tickets and attendees from one place."}</p></div><Link className="primary workspace-cta" to={role === "attendee" ? "/events" : "/events/new"}>{role === "attendee" ? "Explore events" : "Create an event"} →</Link></div><div className="account"><h2>Account details</h2><dl><dt>Name</dt><dd>{user.name}</dd><dt>Email</dt><dd>{user.email}</dd><dt>Role</dt><dd>{user.role}</dd></dl></div><h2>Quick actions</h2>{modules.length ? <div className="modules">{modules.map(m => <div key={m.to}><Link to={m.to}>{m.label}</Link></div>)}</div> : <p>No actions are available yet.</p>}</DashboardLayout>;
}
function PortalRoutes({ routes, links }) { const { loading } = useAuth(); if (loading) return <main className="center">Restoring session…</main>; return <Routes><Route path="/" element={<Navigate to="/dashboard" replace />} /><Route path="/login" element={<AuthForm key="login" register={false} />} /><Route path="/signup" element={<AuthForm key="signup" register />} /><Route path="/dashboard" element={<ProtectedRoute><Dashboard links={links} /></ProtectedRoute>} />{routes.map(r => <Route key={r.path} path={r.path} element={<ProtectedRoute>{r.element}</ProtectedRoute>} />)}<Route path="*" element={<Navigate to="/" replace />} /></Routes>; }
export default function Portal({ role, baseUrl, routes = [], links = [], basename = "/" }) { return <BrowserRouter basename={basename}><AuthProvider role={role} baseUrl={baseUrl}><NavigationContext.Provider value={links}><PortalRoutes routes={routes} links={links} /></NavigationContext.Provider></AuthProvider></BrowserRouter>; }
