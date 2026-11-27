import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { roles, validateCredentials, signToken } from '../utils/auth.js';
import { HttpError } from '../utils/errors.js';
const checkRole = role => { if (!roles.includes(role)) throw new HttpError(404, 'Unknown account type'); };
const session = (user, req) => ({ user: user.toJSON(), token: signToken(user, req.app.locals.jwtSecret) });
export async function register(req, res) {
  const role = req.params.role;
  checkRole(role);
  const { name, email, password } = validateCredentials(req.body, true);
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash, role });
  res.status(201).json(session(user, req));
}
export async function login(req, res) {
  const role = req.params.role;
  checkRole(role);
  const { email, password } = validateCredentials(req.body);
  const user = await User.findOne({ email, role }).select('+passwordHash');
  if (!user || !await bcrypt.compare(password, user.passwordHash)) throw new HttpError(401, 'Invalid email or password for this portal');
  res.json(session(user, req));
}
export function me(req, res) { res.json({ user: req.user.toJSON() }); }
