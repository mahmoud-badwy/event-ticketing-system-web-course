import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';
export const roles = ['organizer', 'attendee'];
export function validateCredentials(body, register = false) {
  const { name, email, password } = body || {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new HttpError(400, 'Enter a valid email');
  if (typeof password !== 'string' || !password.length || Buffer.byteLength(password) > 72 || (register && password.length < 8)) throw new HttpError(400, 'Password must be 8 or more characters and at most 72 bytes');
  if (register && (typeof name !== 'string' || !name.trim() || name.trim().length > 80)) throw new HttpError(400, 'Name must contain 1–80 characters');
  return { name: typeof name === 'string' ? name.trim() : undefined, email: email.trim().toLowerCase(), password };
}
export function signToken(user, secret) {
  return jwt.sign({ sub: String(user._id), role: user.role }, secret, { algorithm: 'HS256', expiresIn: '1h', issuer: 'event-ticketing', audience: 'event-ticketing-apps' });
}
export function verifyToken(token, secret) {
  return jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'event-ticketing', audience: 'event-ticketing-apps' });
}
